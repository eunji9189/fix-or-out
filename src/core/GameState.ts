import {
  DAILY_STIPEND, RESOURCE_PRICE, START_BOSS_TRUST, START_BUDGET, START_MONEY, START_REPUTATION, START_RESOURCES, type Rank,
} from '../config/balance';
import { NIGHT_RECOVERY, START_STAMINA, STRESS_NIGHT_RECOVERY, emptySkills } from '../config/growth';
import { RESOURCE_KEYS, type ResourceKey, type Resources, type Skills } from '../model/Player';
import type { DailyResult } from '../systems/EvaluationSystem';

/** 오늘 하루에만 유효한 이벤트 기록 (다음 날이 되면 초기화) */
export interface TodayFlags {
  meeting: 'none' | 'ontime' | 'late'; // 팀 주간회의 참석 여부
  reportDone: boolean; // 상사 보고를 했는가
  bonus: number; // 이벤트로 얻은 고과 점수
  eventRep: number; // 이벤트로 바뀐 평판
}
export const newToday = (): TodayFlags => ({ meeting: 'none', reportDone: false, bonus: 0, eventRep: 0 });

/** 하루가 바뀌어도 유지되는 진행 상태 (세이브는 M7에서 SaveManager로) */
export interface GameState {
  day: number;
  rank: Rank;
  reputation: number;
  streakDays: number;
  bossTrust: number;
  teamBudget: number;
  resources: Resources;
  history: DailyResult[];
  // ---- M5 ----
  money: number; // 개인 돈 (월급, 퇴근 후 활동)
  skillXp: Skills; // 스킬 누적 XP
  stamina: number;
  maxStamina: number;
  stress: number;
  eduDone: number; // 교육 업무 누적 이수
  reportSuccess: number; // 상사 보고 성공 누적
  promotionCooldown: number; // 진급 심사 불합격 후 재도전 대기(일)
  subordinates: number; // 부하직원 수 (M6)
  moveBuff: boolean; // 운동 효과: 이 날 이동 속도 +5%
  today: TodayFlags;
}

export function newGameState(): GameState {
  return {
    day: 1, rank: 'RESEARCHER', reputation: START_REPUTATION, streakDays: 0, bossTrust: START_BOSS_TRUST,
    teamBudget: START_BUDGET, resources: { ...START_RESOURCES }, history: [],
    money: START_MONEY, skillXp: emptySkills(), stamina: START_STAMINA, maxStamina: START_STAMINA, stress: 0,
    eduDone: 0, reportSuccess: 0, promotionCooldown: 0, subordinates: 0, moveBuff: false, today: newToday(),
  };
}

export const gameState: GameState = newGameState();
export const resetGameState = (): void => { Object.assign(gameState, newGameState()); };

/** 퇴근 정산 결과를 진행 상태에 반영 */
export function applyDayResult(s: GameState, r: DailyResult, resourcesLeft: Resources): void {
  s.reputation = r.repAfter;
  s.streakDays = r.streakAfter;
  s.bossTrust = Math.max(0, Math.min(100, s.bossTrust + r.trustDelta));
  s.resources = { ...resourcesLeft };
  s.history.push(r);
}

/** 정산 화면을 넘기고 퇴근 후 활동까지 끝나면 다음 날로: 일차 +1, 팀 예산 지급, 하룻밤 회복 */
export function advanceDay(s: GameState): void {
  s.day += 1;
  s.teamBudget += DAILY_STIPEND;
  s.stamina = Math.min(s.maxStamina, s.stamina + NIGHT_RECOVERY);
  s.stress = Math.max(0, s.stress - STRESS_NIGHT_RECOVERY);
  if (s.promotionCooldown > 0) s.promotionCooldown -= 1;
  s.today = newToday();
}

// ---- 출근 준비: 리소스 구매 ----
export type Cart = Record<ResourceKey, number>;
export const emptyCart = (): Cart => ({ board: 0, vehicle: 0, gpu: 0, coffee: 0 });
export const cartTotal = (c: Cart): number => RESOURCE_KEYS.reduce((s, k) => s + c[k] * RESOURCE_PRICE[k], 0);

/** 장바구니 수량을 delta만큼 바꾼다. 0 미만이거나 예산을 넘으면 변경하지 않는다. */
export function adjustCart(c: Cart, k: ResourceKey, delta: number, budget: number): Cart {
  const next = { ...c, [k]: c[k] + delta };
  if (next[k] < 0 || cartTotal(next) > budget) return c;
  return next;
}

export function applyPurchase(s: GameState, c: Cart): void {
  const total = cartTotal(c);
  if (total > s.teamBudget) throw new Error('예산 초과');
  s.teamBudget -= total;
  for (const k of RESOURCE_KEYS) s.resources[k] += c[k];
}
