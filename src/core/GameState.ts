import {
  DAILY_STIPEND, RESOURCE_PRICE, START_BOSS_TRUST, START_BUDGET, START_REPUTATION, START_RESOURCES, type Rank,
} from '../config/balance';
import { RESOURCE_KEYS, type ResourceKey, type Resources } from '../model/Player';
import type { DailyResult } from '../systems/EvaluationSystem';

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
}

export function newGameState(): GameState {
  return {
    day: 1, rank: 'RESEARCHER', reputation: START_REPUTATION, streakDays: 0, bossTrust: START_BOSS_TRUST,
    teamBudget: START_BUDGET, resources: { ...START_RESOURCES }, history: [],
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

/** 정산 화면을 넘기면 다음 날로: 일차 +1, 팀 예산 지급 */
export function advanceDay(s: GameState): void {
  s.day += 1;
  s.teamBudget += DAILY_STIPEND;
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
