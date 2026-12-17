/** Supabase 연동: 이메일 계정, 클라우드 세이브, 전체 명예의 전당 TOP 10. 환경변수가 없으면 전부 꺼진 채로(로컬 전용) 동작한다. */
import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';
import { rankIndex, type Rank } from '../config/balance';
import type { GameState } from '../core/GameState';
import { isDevAccount, setDevAccount } from '../core/DevAccess';
import { RANKS } from '../config/balance';
import { clearSave, deserialize, serialize, loadSavedAt, saveGameRaw, type HallRecord } from './SaveSystem';

const URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

export const cloudEnabled = Boolean(URL && KEY);
export const HALL_TOP = 10;

let client: SupabaseClient | null = null;
function sb(): SupabaseClient | null {
  if (!cloudEnabled) return null;
  client ??= createClient(URL as string, KEY as string);
  return client;
}

export interface Account { id: string; email: string }
const toAccount = (s: Session | null): Account | null => (s?.user ? { id: s.user.id, email: s.user.email ?? '' } : null);

let account: Account | null = null;
const listeners = new Set<(a: Account | null) => void>();
export const currentAccount = (): Account | null => account;
export const onAccountChange = (fn: (a: Account | null) => void): (() => void) => { listeners.add(fn); return () => listeners.delete(fn); };

/** 앱 시작 때 한 번: 저장된 세션을 복원하고 이후 로그인/로그아웃 변화를 구독한다. */
export async function initCloud(): Promise<void> {
  const c = sb();
  if (!c) return;
  const { data } = await c.auth.getSession();
  account = toAccount(data.session); setDevAccount(account?.email ?? null);
  c.auth.onAuthStateChange((_e, session) => {
    account = toAccount(session); setDevAccount(account?.email ?? null);
    listeners.forEach((fn) => fn(account));
  });
  listeners.forEach((fn) => fn(account));
}

const KO_ERR: Record<string, string> = {
  invalid_credentials: '이메일 또는 비밀번호가 맞지 않습니다.',
  user_already_exists: '이미 가입된 이메일입니다. 로그인해 주세요.',
  email_exists: '이미 가입된 이메일입니다. 로그인해 주세요.',
  weak_password: '비밀번호가 너무 약합니다. 6자 이상으로 입력해 주세요.',
  email_address_invalid: '이메일 형식이 올바르지 않습니다.',
  over_request_rate_limit: '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.',
  over_email_send_rate_limit: '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.',
  email_not_confirmed: '이메일 확인이 필요한 계정입니다.',
};
const errText = (e: { code?: string; message?: string }): string => KO_ERR[e.code ?? ''] ?? `오류: ${e.message ?? '알 수 없음'}`;

/** 가입. 이메일 확인이 꺼져 있으면 바로 로그인된 상태가 된다. 실패하면 한글 오류 문구를 돌려준다. */
export async function signUp(email: string, password: string): Promise<string | null> {
  const c = sb();
  if (!c) return '연동이 설정되지 않았습니다.';
  const { data, error } = await c.auth.signUp({ email, password });
  if (error) return errText(error);
  if (!data.session) {
    const r = await c.auth.signInWithPassword({ email, password });
    if (r.error) return errText(r.error);
  }
  return null;
}
export async function signIn(email: string, password: string): Promise<string | null> {
  const c = sb();
  if (!c) return '연동이 설정되지 않았습니다.';
  const { error } = await c.auth.signInWithPassword({ email, password });
  return error ? errText(error) : null;
}
/** 로그아웃. 이 기기의 세이브는 계정 것이라 지워서 다음 사람에게 넘어가지 않게 한다 (클라우드에는 그대로 남는다). */
export async function signOut(): Promise<void> { await sb()?.auth.signOut(); clearSave(); }

// ---- 프로필 (이메일은 읽기 전용, 표시 이름만 수정) ----
export interface Profile { email: string; displayName: string; createdAt: string; updatedAt: string }
export async function fetchProfile(): Promise<Profile | null> {
  const c = sb();
  if (!c || !account) return null;
  const { data } = await c.from('profiles').select('email, display_name, created_at, updated_at').eq('id', account.id).maybeSingle();
  return data ? { email: data.email ?? account.email, displayName: data.display_name ?? '', createdAt: data.created_at, updatedAt: data.updated_at } : null;
}
export async function saveDisplayName(name: string): Promise<string | null> {
  const c = sb();
  if (!c || !account) return '로그인이 필요합니다.';
  const { error } = await c.from('profiles').update({ display_name: name.trim().slice(0, 20) || null }).eq('id', account.id);
  return error ? errText(error) : null;
}

// ---- 클라우드 세이브 (계정당 1개) ----
export async function pushSave(s: GameState): Promise<void> {
  const c = sb();
  if (!c || !account) return;
  try { await c.from('saves').upsert({ user_id: account.id, state: JSON.parse(serialize(s)) }); } catch { /* 오프라인이면 다음 저장 때 */ }
}
export async function clearCloudSave(): Promise<void> {
  const c = sb();
  if (!c || !account) return;
  try { await c.from('saves').delete().eq('user_id', account.id); } catch { /* 무시 */ }
}
/** 클라우드 세이브가 이 기기의 세이브보다 새로우면 내려받아 로컬 세이브로 쓴다. 내려받았으면 true. */
export async function pullSaveIfNewer(): Promise<boolean> {
  const c = sb();
  if (!c || !account) return false;
  try {
    const { data } = await c.from('saves').select('state, updated_at').eq('user_id', account.id).maybeSingle();
    if (!data) return false;
    const remoteAt = Date.parse(data.updated_at);
    if (loadSavedAt() >= remoteAt) return false;
    const st = deserialize(JSON.stringify({ v: (data.state as { v?: number }).v, state: (data.state as { state?: unknown }).state }));
    if (!st) return false;
    saveGameRaw(st, remoteAt);
    return true;
  } catch { return false; }
}

// ---- 전체 명예의 전당 ----
/** 로그인한 사용자의 회차 기록을 올린다. 로그아웃 상태면 올리지 않는다. */
export async function submitRecord(r: HallRecord): Promise<void> {
  const c = sb();
  if (!c || !account || isDevAccount()) return; // 개발용 계정은 올리지 않는다
  try {
    await c.from('hall_of_fame').insert({
      user_id: account.id, name: (r.name || '무명').slice(0, 20), rank: r.rank, rank_idx: rankIndex(r.rank),
      day: r.day, max_rep: r.maxRep, s_count: r.sCount, ending: r.ending,
    });
  } catch { /* 무시 */ }
}
/** 모든 사용자 중 상위 10명. 실패하면 null. */
export async function fetchTop10(): Promise<HallRecord[] | null> {
  const c = sb();
  if (!c) return null;
  try {
    const { data, error } = await c.from('hall_of_fame').select('name, rank, day, max_rep, s_count, ending')
      .order('ending', { ascending: false }).order('rank_idx', { ascending: false }).order('day', { ascending: false }).limit(HALL_TOP);
    if (error || !data) return null;
    return data.filter((d) => RANKS.includes(d.rank as Rank)).map((d) => ({ name: d.name, rank: d.rank as Rank, day: d.day, maxRep: d.max_rep, sCount: d.s_count, ending: d.ending }));
  } catch { return null; }
}
