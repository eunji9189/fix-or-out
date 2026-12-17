/** 성장 시스템 (M5): 스킬, 진급 판정, 하루 정산 반영, 월급. 화면과 무관한 순수 로직. */
import {
  DAYS_PER_MONTH, GRADE_BONUS, PROMOTION, SALARY, nextRank, rankIndex, yearOf, type Grade, type Rank,
} from '../config/balance';
import {
  BURNOUT_STRESS, BURNOUT_TARGET_MUL, EDU_XP, INTEL_LEVEL_XP, INTEL_MAX_LEVEL, INTEL_XP_PER_TASK, INTELLIGENCE_MIN_RANK_IDX, SKILL_LEVEL_XP, SKILL_MAX_LEVEL, SKILL_SPEED_PER_LEVEL, STEP_SKILL,
  STRESS_PER_TAKEN, XP_PER_VALUE, doorEvent,
} from '../config/growth';
import { applyDayResult, type GameState } from '../core/GameState';
import { SKILL_KEYS, type Resources, type SkillKey, type Skills } from '../model/Player';
import type { StepKind, Task } from '../model/Task';
import { budgetPayout, type BudgetPayout } from './EconomySystem';
import { clampRep, type DailyResult } from './EvaluationSystem';
import { addSubWork } from './SubordinateSystem';
import { equipEffects } from './WardrobeSystem';

// ---- 스킬 ----
export function skillLevel(xp: number): number {
  let lv = 0;
  SKILL_LEVEL_XP.forEach((need, i) => { if (xp >= need) lv = i; });
  return Math.min(SKILL_MAX_LEVEL, lv);
}

// ---- 지능 ----
export function intelLevel(xp: number): number {
  let lv = 0;
  INTEL_LEVEL_XP.forEach((need, i) => { if (xp >= need) lv = i; });
  return Math.min(INTEL_MAX_LEVEL, lv);
}
/** 지능 스탯은 선임연구원부터 올릴 수 있고 효과가 있다 */
export const intelUnlocked = (s: GameState): boolean => rankIndex(s.rank) >= INTELLIGENCE_MIN_RANK_IDX;
/** 한 번에 들 수 있는 업무 수: 1개 + 지능 레벨 (선임 미만은 1개) */
export const carryCapFor = (s: GameState): number => (intelUnlocked(s) ? 1 + intelLevel(s.intelXp) : 1);
/** 지능 XP를 더하고 레벨이 올랐는지 돌려준다 */
export function addIntelXp(s: GameState, n: number): boolean {
  const before = intelLevel(s.intelXp);
  s.intelXp += n;
  return intelLevel(s.intelXp) > before;
}

/** 스킬 레벨이 높을수록 해당 단계의 작업량이 줄어든다 (EDU는 영향 없음) */
export function skillAmountMul(xp: Skills): (kind: StepKind) => number {
  return (kind) => {
    const sk = STEP_SKILL[kind];
    return sk ? 1 - SKILL_SPEED_PER_LEVEL * skillLevel(xp[sk]) : 1;
  };
}

/** 스킬 레벨 + 코스튬 효과(코딩 속도, 차량 시험 시간)를 합친 단계별 작업량 배율 */
export function amountMulFor(s: GameState): (kind: StepKind) => number {
  const base = skillAmountMul(s.skillXp);
  const fx = equipEffects(s);
  return (kind) => {
    let m = base(kind);
    if (STEP_SKILL[kind] === 'coding') m *= 1 - fx.codeSpeed;
    if (kind === 'VEHICLE_TEST') m *= 1 - fx.testSpeed;
    return m;
  };
}

/** 완료한 업무에서 얻는 스킬 XP: 업무 가치 / 5를 업무가 쓰는 스킬들에 나눠준다 */
export function skillXpFromTasks(tasks: readonly Task[]): Partial<Skills> {
  const gains: Partial<Skills> = {};
  for (const t of tasks) {
    if (t.state !== 'COMPLETED') continue;
    const skills = [...new Set(t.steps.map((k) => STEP_SKILL[k]).filter((x): x is SkillKey => x !== null))];
    if (skills.length === 0) continue;
    const xp = Math.max(1, Math.round(t.value / XP_PER_VALUE));
    const each = Math.max(1, Math.round(xp / skills.length));
    for (const sk of skills) gains[sk] = (gains[sk] ?? 0) + each;
  }
  return gains;
}

/** XP를 더하고, 레벨이 오른 스킬 목록을 돌려준다 */
export function addSkillXp(s: GameState, gains: Partial<Skills>): SkillKey[] {
  const ups: SkillKey[] = [];
  for (const k of SKILL_KEYS) {
    const g = gains[k];
    if (!g) continue;
    const before = skillLevel(s.skillXp[k]);
    s.skillXp[k] += g;
    if (skillLevel(s.skillXp[k]) > before) ups.push(k);
  }
  return ups;
}

export const lowestSkill = (xp: Skills): SkillKey => SKILL_KEYS.reduce((a, b) => (xp[b] < xp[a] ? b : a));

// ---- 진급 ----
export interface PromotionCheck { label: string; ok: boolean; cur: string }
export interface PromotionStatus { next: Rank | null; checks: PromotionCheck[]; ready: boolean }

export function promotionStatus(s: GameState): PromotionStatus {
  const req = PROMOTION[s.rank];
  const next = nextRank(s.rank);
  if (!req || !next) return { next: null, checks: [], ready: false };
  const checks: PromotionCheck[] = [
    { label: `평판 ${req.rep} 이상 ${req.days}일 연속`, ok: s.streakDays >= req.days, cur: `${s.streakDays}/${req.days}일` },
  ];
  if (req.minYear > 1) checks.push({ label: `${req.minYear}년차 이상`, ok: yearOf(s.day) >= req.minYear, cur: `${yearOf(s.day)}년차` });
  if (req.edu) checks.push({ label: `교육 업무 ${req.edu}개 이수`, ok: s.eduDone >= req.edu, cur: `${Math.min(s.eduDone, req.edu)}/${req.edu}` });
  if (req.reports) checks.push({ label: `상사 보고 ${req.reports}회 성공`, ok: s.reportSuccess >= req.reports, cur: `${Math.min(s.reportSuccess, req.reports)}/${req.reports}` });
  if (req.subs) checks.push({ label: `부하직원 ${req.subs}명`, ok: s.subs.length >= req.subs, cur: `${s.subs.length}/${req.subs}` });
  if (req.kpi) checks.push({ label: `팀 KPI A 이상 ${req.kpi}개월 연속`, ok: kpiMonths(s.history, req.kpi), cur: '-' });
  if (req.execs) checks.push({ label: `경영진 회의 ${req.execs}회 성공`, ok: s.execSuccess >= req.execs, cur: `${Math.min(s.execSuccess, req.execs)}/${req.execs}` });
  if (req.clients) checks.push({ label: `고객사 회의 ${req.clients}회 성공`, ok: s.clientSuccess >= req.clients, cur: `${Math.min(s.clientSuccess, req.clients)}/${req.clients}` });
  if (req.blocked) checks.push({ label: req.blocked, ok: false, cur: '-' });
  if (s.promotionCooldown > 0) checks.push({ label: '심사 재도전 대기', ok: false, cur: `${s.promotionCooldown}일` });
  return { next, checks, ready: checks.every((c) => c.ok) };
}

/** 팀 KPI: 최근 n개월(5일 단위)의 월평균 등급 점수가 모두 A(90) 이상인가. 기록이 모자라면 false. */
export function kpiMonths(history: readonly DailyResult[], n: number): boolean {
  if (history.length < n * DAYS_PER_MONTH) return false;
  for (let m = 0; m < n; m++) {
    const chunk = history.slice(history.length - (m + 1) * DAYS_PER_MONTH, history.length - m * DAYS_PER_MONTH);
    if (chunk.reduce((a, r) => a + GRADE_POINTS[r.grade], 0) / chunk.length < GRADE_POINTS.A) return false;
  }
  return true;
}
export const GRADE_POINTS: Record<Grade, number> = { S: 100, A: 90, B: 75, C: 55, D: 30 };
/** 심사 1단계 "실적 요약": 최근 n일 고과 등급 평균 점수 (0~100) */
export function performanceScore(history: readonly DailyResult[], n = 5): number {
  const recent = history.slice(-n);
  if (recent.length === 0) return 0;
  return Math.round(recent.reduce((a, r) => a + GRADE_POINTS[r.grade], 0) / recent.length);
}

export const PROMOTION_WEIGHTS = { performance: 0.4, presentation: 0.3, quiz: 0.3 };
export const promotionScore = (performance: number, presentation: number, quiz: number): number =>
  Math.round(performance * PROMOTION_WEIGHTS.performance + presentation * PROMOTION_WEIGHTS.presentation + quiz * PROMOTION_WEIGHTS.quiz);

/** 심사 결과 반영. 합격하면 진급(연속일 초기화), 불합격이면 재도전 대기에 들어간다. */
export function resolvePromotion(s: GameState, score: number): { passed: boolean; cutoff: number; newRank: Rank | null } {
  const req = PROMOTION[s.rank];
  const next = nextRank(s.rank);
  if (!req || !next) throw new Error('진급할 수 없는 직급');
  const passed = score >= req.cutoff;
  if (passed) { s.rank = next; s.streakDays = 0; s.promotionCooldown = 0; }
  else s.promotionCooldown = req.cooldown;
  return { passed, cutoff: req.cutoff, newRank: passed ? next : null };
}

// ---- 하루 정산 ----
export const isBurnout = (s: GameState): boolean => s.stress >= BURNOUT_STRESS;
export const targetMulFor = (s: GameState): number => (isBurnout(s) ? BURNOUT_TARGET_MUL : 1);

/** 퇴근 직전: 오늘 일정(주간회의/고객사/경영진)에 있던 회의에 오지 않았다면 불참 처리 (평판 -1, 상사 신뢰 -3). 평가 전에 호출한다. */
export function closeDayEvents(s: GameState): { missedMeeting: boolean } {
  const missed = doorEvent(s.day, rankIndex(s.rank)) !== null && s.today.meeting === 'none';
  if (missed) {
    s.reputation = clampRep(s.reputation - 1);
    s.today.eventRep -= 1;
    s.bossTrust = Math.max(0, s.bossTrust - 3);
  }
  return { missedMeeting: missed };
}

export interface Settlement {
  skillGains: Partial<Skills>;
  intelGain: number;
  intelUp: boolean;
  levelUps: SkillKey[];
  salary: { amount: number; pct: number } | null;
  eduDone: number; // 오늘 이수한 교육 업무 수
  missedMeeting: boolean;
  delegated: number; // 부하가 끝까지 처리한 업무 수
  budget: BudgetPayout; // 내일 들어올 팀 예산 (전날 등급 반영, D는 0)
}

/** 월급: 5일마다 직급 월급 +- 성과급(최근 5일 등급 평균, 최대 +-20%) */
export function monthlyPay(rank: Rank, history: readonly DailyResult[]): { amount: number; pct: number } {
  const recent = history.slice(-DAYS_PER_MONTH);
  const pct = recent.length ? recent.reduce((a, r) => a + GRADE_BONUS[r.grade], 0) / recent.length : 0;
  return { amount: Math.round(SALARY[rank] * (1 + pct)), pct };
}

/** 퇴근 정산 결과를 진행 상태에 모두 반영한다 (고과, 스킬, 교육 이수, 체력/스트레스, 월급). */
export function settleDay(
  s: GameState, r: DailyResult,
  world: { tasks: readonly Task[]; resources: Resources; vitals: { stamina: number }; stats?: { delegated: number }; subWork?: Record<number, number> },
  missedMeeting = false,
): Settlement {
  applyDayResult(s, r, world.resources);
  s.moveBuff = false;
  s.stamina = world.vitals.stamina;
  const taken = world.tasks.filter((t) => t.state === 'TAKEN_OVER').length;
  s.stress = Math.min(100, s.stress + Math.round(taken * STRESS_PER_TAKEN * (1 - equipEffects(s).stressGain)));
  addSubWork(s, world.subWork ?? {});

  const eduDone = world.tasks.filter((t) => t.state === 'COMPLETED' && t.typeId === 'edu').length;
  s.eduDone += eduDone;
  const gains = skillXpFromTasks(world.tasks);
  if (eduDone > 0) { const k = lowestSkill(s.skillXp); gains[k] = (gains[k] ?? 0) + EDU_XP * eduDone; }
  const levelUps = addSkillXp(s, gains);
  const intelGain = intelUnlocked(s) ? world.tasks.filter((t) => t.state === 'COMPLETED').length * INTEL_XP_PER_TASK : 0;
  const intelUp = intelGain > 0 && addIntelXp(s, intelGain);

  let salary: Settlement['salary'] = null;
  if (r.day % DAYS_PER_MONTH === 0) { salary = monthlyPay(r.rank, s.history); s.money += salary.amount; }
  const st: Settlement = {
    skillGains: gains, levelUps, intelGain, intelUp, salary, eduDone, missedMeeting,
    delegated: world.stats?.delegated ?? 0, budget: budgetPayout(r.rank, r.grade),
  };
  r.settle = st;
  return st;
}
