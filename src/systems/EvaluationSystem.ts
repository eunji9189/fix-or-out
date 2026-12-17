import {
  GRADE_MIN_RATE, INTERVIEW_TAKEN_COUNT, BOSS_TRUST_LOSS, PROMOTION, RANK_BALANCE, REP_DELTA, takenPenalty, targetPaceMul, type Grade, type Rank,
} from '../config/balance';
import type { TaskWorld } from './TaskStateMachine';
import type { Settlement } from './ProgressionSystem';

export interface TaskLine { label: string; amount: number }

export interface DailyResult {
  day: number;
  rank: Rank;
  earned: number; // Σ(가치 × 품질 × 정시배수)
  penalty: number; // 상사가 대신 처리한 업무 감점 합
  net: number;
  target: number; // 직급별 일일 기대 점수
  rate: number; // net / target
  grade: Grade;
  repBefore: number;
  repAfter: number;
  repDelta: number; // 등급 변동 − 자연 감소
  streakBefore: number;
  streakAfter: number;
  repNeeded: number | null; // 다음 진급 평판 기준
  streakNeeded: number | null;
  completed: TaskLine[];
  taken: TaskLine[];
  unfinished: string[];
  interview: boolean; // 상사 대신 처리 3건 이상 → 면담 (이벤트 본체는 M4)
  trustDelta: number;
  bonus: number; // 이벤트(보고 등)로 얻은 점수
  eventRep: number; // 이벤트로 바뀐 평판 (repBefore에는 이미 반영됨)
  burnout: boolean; // 번아웃으로 기대 점수가 올라갔는가
  settle?: Settlement; // 스킬/월급 등 정산 (settleDay가 채움)
}

export const gradeFor = (rate: number): Grade => GRADE_MIN_RATE.find(([, min]) => rate >= min)?.[0] ?? 'D';
export const clampRep = (n: number): number => Math.max(0, Math.min(100, n));

/** 퇴근 시점의 월드 상태로 하루 고과를 계산한다 (PLAN 10.1, 10.2). 월드는 finishDay() 이후여야 한다. */
export function evaluateDay(a: {
  day: number; rank: Rank; world: TaskWorld; reputation: number; streakDays: number;
  bonus?: number; eventRep?: number; targetMul?: number;
}): DailyResult {
  const { world } = a;
  const bal = RANK_BALANCE[a.rank];
  const done = world.tasks.filter((t) => t.state === 'COMPLETED');
  const taken = world.tasks.filter((t) => t.state === 'TAKEN_OVER');
  const unfinished = world.active;
  const earned = done.reduce((s, t) => s + t.score, 0);
  const penalty = taken.reduce((s, t) => s + takenPenalty(t.value), 0);
  const bonus = a.bonus ?? 0;
  const targetMul = a.targetMul ?? 1;
  const target = Math.round(bal.dailyTarget * targetMul * targetPaceMul(a.day));
  const net = earned + bonus - penalty;
  const rate = net / target;
  const grade = gradeFor(rate);
  const repDelta = REP_DELTA[grade] - bal.repDecay;
  const repAfter = clampRep(a.reputation + repDelta);
  const promo = PROMOTION[a.rank];
  const streakAfter = promo && repAfter >= promo.rep ? a.streakDays + 1 : 0;
  return {
    day: a.day, rank: a.rank, earned, penalty, net, target, rate, grade,
    repBefore: a.reputation, repAfter, repDelta: repAfter - a.reputation,
    streakBefore: a.streakDays, streakAfter,
    repNeeded: promo?.rep ?? null, streakNeeded: promo?.days ?? null,
    completed: done.map((t) => ({ label: t.label, amount: t.score })),
    taken: taken.map((t) => ({ label: t.label, amount: -takenPenalty(t.value) })),
    unfinished: unfinished.map((t) => t.label),
    interview: taken.length >= INTERVIEW_TAKEN_COUNT,
    trustDelta: -BOSS_TRUST_LOSS * taken.length,
    bonus, eventRep: a.eventRep ?? 0, burnout: targetMul > 1,
  };
}
