/** 세이브(localStorage, 버전 필드 포함)와 명예의 전당 (PLAN 10.2, 15장). 저장소는 주입할 수 있어 테스트가 쉽다. */
import { OUT_DAYS, RANKS, WARN_DAYS, rankIndex, type Rank } from '../config/balance';
import { newGameState, type GameState } from '../core/GameState';

import { restoreOfficeThemes } from './OfficeThemeSystem';

export interface KV { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }
export const SAVE_KEY = 'fixout.save';
export const HALL_KEY = 'fixout.hall';
export const SAVE_AT_KEY = 'fixout.save.at';
export const SAVE_VERSION = 1;
export const HALL_MAX = 10;

const defaultStore = (): KV | null => (typeof localStorage === 'undefined' ? null : localStorage);

export function serialize(s: GameState): string { return JSON.stringify({ v: SAVE_VERSION, state: s }); }

/** 세이브 문자열을 상태로. 버전이 다르거나 깨졌으면 null. 빠진 필드는 새 게임 기본값으로 채운다. */
export function deserialize(raw: string | null): GameState | null {
  if (!raw) return null;
  try {
    const d = JSON.parse(raw) as { v?: number; state?: Partial<GameState> };
    if (d.v !== SAVE_VERSION || !d.state || typeof d.state.day !== 'number' || !RANKS.includes(d.state.rank as Rank)) return null;
    const state = { ...newGameState(), ...d.state };
    restoreOfficeThemes(state);
    return state;
  } catch { return null; }
}

export function saveGame(s: GameState, store: KV | null = defaultStore()): void { saveGameRaw(s, Date.now(), store); }
/** 저장 시각(ms)을 함께 남긴다. 클라우드 세이브와 새로움을 비교하는 데 쓴다. */
export function saveGameRaw(s: GameState, at: number, store: KV | null = defaultStore()): void { store?.setItem(SAVE_KEY, serialize(s)); store?.setItem(SAVE_AT_KEY, String(at)); }
export function loadSavedAt(store: KV | null = defaultStore()): number { return Number(store?.getItem(SAVE_AT_KEY) ?? 0) || 0; }
export function loadGame(store: KV | null = defaultStore()): GameState | null { return deserialize(store?.getItem(SAVE_KEY) ?? null); }
export const hasSave = (store: KV | null = defaultStore()): boolean => loadGame(store) !== null;
export function clearSave(store: KV | null = defaultStore()): void { store?.removeItem(SAVE_KEY); store?.removeItem(SAVE_AT_KEY); }

// ---- 권고사직 ----
export const isOut = (s: GameState): boolean => s.lowRepDays >= OUT_DAYS;
export const isWarned = (s: GameState): boolean => s.lowRepDays >= WARN_DAYS;
/** Out까지 남은 일수 (경고 전이면 null) */
export const daysToOut = (s: GameState): number | null => (isWarned(s) ? Math.max(0, OUT_DAYS - s.lowRepDays) : null);

// ---- 명예의 전당 ----
export interface HallRecord { name?: string; rank: Rank; day: number; maxRep: number; sCount: number; ending: boolean }
export const recordOf = (s: GameState, ending: boolean): HallRecord => ({ name: s.playerName, rank: s.rank, day: s.day, maxRep: Math.round(s.maxRep), sCount: s.sCount, ending });

/** 엔딩 > 최종 직급 > 근속 일수 순으로 정렬 */
export const compareRecords = (a: HallRecord, b: HallRecord): number =>
  Number(b.ending) - Number(a.ending) || rankIndex(b.rank) - rankIndex(a.rank) || b.day - a.day;

export function loadHall(store: KV | null = defaultStore()): HallRecord[] {
  try { const a = JSON.parse(store?.getItem(HALL_KEY) ?? '[]'); return Array.isArray(a) ? a : []; } catch { return []; }
}
export function addRecord(rec: HallRecord, store: KV | null = defaultStore()): HallRecord[] {
  const list = [...loadHall(store), rec].sort(compareRecords).slice(0, HALL_MAX);
  store?.setItem(HALL_KEY, JSON.stringify(list));
  return list;
}
