/** 부하직원: TO, 채용(팀 예산 일회성 도입비), 사기, 숙련도, 위임 시 처리 능력 (PLAN 11장). 화면과 무관한 순수 로직. */
import { rankIndex } from '../config/balance';
import {
  DISPATCHER_FEE, DISPATCHER_UNLOCK, DISPATCH_MIN, DOC_DUE_BONUS, LOW_MORALE, LOW_MORALE_QUALITY, LOW_MORALE_SPEED, PARTY_COST, PARTY_MORALE, PARTY_STAMINA_COST, PRAISE_MORALE,
  START_MORALE, SUB_HANDLES, SUB_MAX_LEVEL, SUB_NAMES, SUB_LEVEL_SPEED, SUB_TIER, SUB_TO, SUB_TYPE_KO, SUB_XP_PER_LEVEL,
  type SubTier, type SubType,
} from '../config/subordinates';
import type { GameState } from '../core/GameState';
import { yearOf } from '../config/balance';
import type { StepKind, SubInfo } from '../model/Task';
import type { Subordinate } from '../model/Subordinate';

/** 지금 직급/연차에서 쓸 수 있는 TO */
export function toFor(s: GameState): number {
  const t = SUB_TO[s.rank];
  return yearOf(s.day) >= t.minYear ? t.to : 0;
}

export const tierUnlocked = (s: GameState, tier: SubTier): boolean => rankIndex(s.rank) >= rankIndex(SUB_TIER[tier].unlock);

/** 채용할 수 없는 이유 (없으면 null) */
export function hireBlockedReason(s: GameState, tier: SubTier): string | null {
  const t = SUB_TO[s.rank];
  if (t.to === 0) return '이 직급은 부하직원이 없습니다';
  if (yearOf(s.day) < t.minYear) return `${t.minYear}년차부터 채용할 수 있습니다`;
  if (!tierUnlocked(s, tier)) return `${rankKoShort(SUB_TIER[tier].unlock)}부터 채용 가능`;
  if (s.subs.length >= toFor(s)) return 'TO가 가득 찼습니다';
  if (s.teamBudget < SUB_TIER[tier].fee) return '팀 예산이 부족합니다';
  return null;
}
const RANK_SHORT: Record<string, string> = {
  RESEARCHER: '연구원', SENIOR: '선임', PRINCIPAL: '책임', PART_LEAD: '파트장', TEAM_LEAD: '팀장', DIRECTOR: '실장', LAB_HEAD: '연구소장', DIVISION_HEAD: '본부장',
};
const rankKoShort = (r: string): string => RANK_SHORT[r] ?? r;

/** 채용: 도입비를 팀 예산에서 한 번 낸다. AI는 타입이 항상 ai. */
export function hire(s: GameState, tier: SubTier, type: SubType): Subordinate {
  const why = hireBlockedReason(s, tier);
  if (why) throw new Error(why);
  if ((tier === 'AI') !== (type === 'ai')) throw new Error('타입이 맞지 않습니다');
  s.teamBudget -= SUB_TIER[tier].fee;
  const id = s.nextSubId++;
  const sub: Subordinate = {
    id, name: tier === 'AI' ? `AI-${String(id).padStart(2, '0')}` : SUB_NAMES[(id - 1) % SUB_NAMES.length], type, tier,
    xp: 0, morale: tier === 'AI' ? 100 : START_MORALE, praisedToday: false,
  };
  s.subs.push(sub);
  return sub;
}

/** 내보내기: 도입비는 돌려받지 못한다 */
export function fire(s: GameState, id: number): void { s.subs = s.subs.filter((u) => u.id !== id); }

export const subLevel = (u: Subordinate): number => (u.tier === 'AI' ? SUB_MAX_LEVEL : Math.min(SUB_MAX_LEVEL, Math.floor(u.xp / SUB_XP_PER_LEVEL)));
export const lowMorale = (u: Subordinate): boolean => u.type !== 'ai' && u.morale <= LOW_MORALE;
export const subLabel = (u: Subordinate): string => (u.tier === 'AI' ? 'AI 에이전트' : `${SUB_TIER[u.tier].label} / ${SUB_TYPE_KO[u.type]}`);

/** 책상에서 위임받은 업무를 처리하는 능력 (사기 낮으면 느리고 실수가 늘어난다) */
export function subInfo(u: Subordinate): SubInfo {
  const tier = SUB_TIER[u.tier];
  const handles = SUB_HANDLES[u.type];
  const low = lowMorale(u);
  return {
    subId: u.id, name: u.name,
    handles: (k: StepKind) => handles === 'ALL' || handles.includes(k),
    speed: tier.speed * (1 + SUB_LEVEL_SPEED * subLevel(u)) * (low ? LOW_MORALE_SPEED : 1),
    quality: tier.quality * (low ? LOW_MORALE_QUALITY : 1),
  };
}

/** 칭찬(대화): 하루 한 번 사기 +10 */
export function praise(s: GameState, id: number): 'ok' | 'done' | 'ai' | 'none' {
  const u = s.subs.find((x) => x.id === id);
  if (!u) return 'none';
  if (u.type === 'ai') return 'ai';
  if (u.praisedToday) return 'done';
  u.praisedToday = true;
  u.morale = Math.min(100, u.morale + PRAISE_MORALE);
  return 'ok';
}

/** 회식: 개인 돈을 내고 모든 부하 사기 +20, 다음 날 체력 -10 (퇴근 후 활동 "회식") */
export function partyBlockedReason(s: GameState): string | null {
  if (s.subs.length === 0) return '부하직원이 없습니다';
  if (s.money < PARTY_COST) return '돈이 부족합니다';
  return null;
}
export function applyParty(s: GameState): void {
  const why = partyBlockedReason(s);
  if (why) throw new Error(why);
  s.money -= PARTY_COST;
  for (const u of s.subs) if (u.type !== 'ai') u.morale = Math.min(100, u.morale + PARTY_MORALE);
  s.stamina = Math.max(0, s.stamina - PARTY_STAMINA_COST);
}

/** 하루 동안 처리한 단계 수만큼 숙련도 XP를 올린다 */
export function addSubWork(s: GameState, work: Readonly<Record<number, number>>): void {
  for (const u of s.subs) u.xp += work[u.id] ?? 0;
}

/** 업무 분배 담당을 고용했으면 업무 한 건을 나눠 주는 간격(게임 분), 아니면 null */
export const dispatchEveryFor = (s: GameState): number | null => (s.dispatcher ? DISPATCH_MIN / SUB_TIER.SENIOR.speed : null);

export function dispatcherBlockedReason(s: GameState): string | null {
  if (s.dispatcher) return '이미 고용했습니다';
  if (rankIndex(s.rank) < rankIndex(DISPATCHER_UNLOCK)) return `${rankKoShort(DISPATCHER_UNLOCK)}부터 고용 가능`;
  if (s.teamBudget < DISPATCHER_FEE) return '팀 예산이 부족합니다';
  return null;
}
/** 고용: TO를 쓰지 않는다. 도입비는 팀 예산에서 한 번, 환불 없음 */
export function hireDispatcher(s: GameState): void {
  const why = dispatcherBlockedReason(s);
  if (why) throw new Error(why);
  s.teamBudget -= DISPATCHER_FEE;
  s.dispatcher = { name: SUB_NAMES[(s.nextSubId++ - 1) % SUB_NAMES.length] };
}
export function fireDispatcher(s: GameState): void { s.dispatcher = null; }

/** 문서/PM형 부하가 있으면 모든 업무 due +10% (중복 적용 없음) */
export const dueBonusFor = (s: GameState): number => (s.subs.some((u) => u.type === 'doc') ? DOC_DUE_BONUS : 1);
