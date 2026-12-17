import { devAccess } from './DevAccess';
import type { OfficeThemeId } from '../config/officeThemes';
import {
  RESOURCE_PRICE, START_BOSS_TRUST, START_BUDGET, START_MONEY, START_REPUTATION, START_RESOURCES, type Rank,
} from '../config/balance';
import { NIGHT_RECOVERY, START_STAMINA, STRESS_NIGHT_RECOVERY, emptySkills } from '../config/growth';
import { RESOURCE_KEYS, type ResourceKey, type Resources, type Skills } from '../model/Player';
import { HISTORY_KEEP, LOW_REP } from '../config/balance';
import type { Slot } from '../config/items';
import { MORALE_DAILY_DROP } from '../config/subordinates';
import type { Subordinate } from '../model/Subordinate';
import type { DailyResult } from '../systems/EvaluationSystem';
import { budgetPayout } from '../systems/EconomySystem';

/** 오늘 하루에만 유효한 이벤트 기록 (다음 날이 되면 초기화) */
export interface TodayFlags {
  meeting: 'none' | 'ontime' | 'late'; // 팀 주간회의 참석 여부
  reportDone: boolean; // 상사 보고를 했는가
  bonus: number; // 이벤트로 얻은 고과 점수
  eventRep: number; // 이벤트로 바뀐 평판
}
export const newToday = (): TodayFlags => ({ meeting: 'none', reportDone: false, bonus: 0, eventRep: 0 });

export type Gender = 'M' | 'F';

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
  // ---- M6 ----
  subs: Subordinate[]; // 부하직원 (책상 순서대로 앉는다)
  nextSubId: number;
  dispatcher: { name: string } | null; // 업무 분배 담당 (TO 밖, 지시함 옆에 서 있음)
  owned: string[]; // 산 코스튬
  equipped: Partial<Record<Slot, string>>; // 착용 중 (세트는 상의/하의 두 칸에 같은 id)
  costumeOwnHair: boolean; // 뽑기 코스튬을 입어도 전용 머리 대신 내 머리
  officeTheme: OfficeThemeId;
  ownedOfficeThemes: OfficeThemeId[];
  gender: Gender;
  baseHair: string; // 캐릭터 만들기에서 고른 기본 머리 (HairArt.BASE_HAIRS, 비어 있으면 성별 기본값)
  playerName: string;
  // ---- M7 ----
  clientSuccess: number; // 고객사 회의 성공 누적
  execSuccess: number; // 경영진 회의 성공 누적
  lowRepDays: number; // 평판 10 미만으로 보낸 연속 일수 (권고사직 경고/Out)
  sCount: number; // S등급 횟수 (회차 기록)
  maxRep: number; // 최고 평판
  moveBuff: boolean; // 운동 효과: 이 날 이동 속도 +5%
  intelXp: number; // 지능 누적 XP (자기계발)
  today: TodayFlags;
}

export function newGameState(): GameState {
  return {
    day: 1, rank: 'RESEARCHER', reputation: START_REPUTATION, streakDays: 0, bossTrust: START_BOSS_TRUST,
    teamBudget: START_BUDGET, resources: { ...START_RESOURCES }, history: [],
    money: START_MONEY, skillXp: emptySkills(), stamina: START_STAMINA, maxStamina: START_STAMINA, stress: 0,
    eduDone: 0, reportSuccess: 0, promotionCooldown: 0, subs: [], nextSubId: 1, dispatcher: null, owned: [], equipped: {}, costumeOwnHair: false, officeTheme: 'default', ownedOfficeThemes: [], gender: 'M', baseHair: '', playerName: '신입', clientSuccess: 0, execSuccess: 0, lowRepDays: 0, sCount: 0, maxRep: START_REPUTATION, moveBuff: false, intelXp: 0, today: newToday(),
  };
}

export const gameState: GameState = newGameState();
export const resetGameState = (): void => { Object.assign(gameState, newGameState()); };

let devRun = false;
export const isDevRun = (): boolean => devAccess() && devRun;

export function startDevRun(rank: Rank): void {
  devRun = true;
  resetGameState();
  gameState.rank = rank;
  gameState.playerName = '테스트';
}

export function endDevRun(): void {
  if (!isDevRun()) return;
  devRun = false;
  resetGameState();
}

/** 퇴근 정산 결과를 진행 상태에 반영 */
export function applyDayResult(s: GameState, r: DailyResult, resourcesLeft: Resources): void {
  s.reputation = r.repAfter;
  s.lowRepDays = r.repAfter < LOW_REP ? s.lowRepDays + 1 : 0;
  if (r.grade === 'S') s.sCount += 1;
  s.maxRep = Math.max(s.maxRep, r.repAfter);
  s.streakDays = r.streakAfter;
  s.bossTrust = Math.max(0, Math.min(100, s.bossTrust + r.trustDelta));
  s.resources = { ...resourcesLeft };
  s.history.push(r);
}

/** 정산 화면을 넘기고 퇴근 후 활동까지 끝나면 다음 날로: 일차 +1, 팀 예산 지급(전날 등급 반영), 하룻밤 회복, 부하 사기 */
export function advanceDay(s: GameState): void {
  s.day += 1;
  if (s.history.length > HISTORY_KEEP) s.history = s.history.slice(-HISTORY_KEEP);
  const last = s.history[s.history.length - 1];
  if (last) s.teamBudget += budgetPayout(last.rank, last.grade).amount;
  for (const u of s.subs) { u.praisedToday = false; if (u.type !== 'ai') u.morale = Math.max(0, u.morale - MORALE_DAILY_DROP); }
  s.stamina = Math.min(s.maxStamina, s.stamina + NIGHT_RECOVERY);
  s.stress = Math.max(0, s.stress - STRESS_NIGHT_RECOVERY);
  if (s.promotionCooldown > 0) s.promotionCooldown -= 1;
  s.today = newToday();
}

// ---- 출근 준비: 리소스 구매 ----
export type Cart = Record<ResourceKey, number>;
export const emptyCart = (): Cart => ({ board: 0, gpu: 0, coffee: 0 });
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
