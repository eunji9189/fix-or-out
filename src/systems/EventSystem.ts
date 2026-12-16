/** 회의/보고/진급 심사 이벤트 로직 (PLAN 9장). 질의응답 퀴즈, 발표 리듬 미니게임, 결과 반영. */
import type { Facing } from '../config/assets';
import { EVENT_DEFS, type EventId, type Question } from '../config/events';
import { MEETING_LATE_MIN } from '../config/growth';
import { equipEffects } from './WardrobeSystem';
import type { GameState } from '../core/GameState';
import type { RNG } from '../core/RNG';
import { clampRep } from './EvaluationSystem';
import { skillLevel } from './ProgressionSystem';

// ---- 질의응답 ----
export interface QuizState { questions: Question[]; answers: number[]; bonus: number }

function shuffle<T>(arr: readonly T[], rng: RNG): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng.next() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** 질문 풀에서 count개를 뽑고, 보기 순서를 섞는다 (정답이 항상 1번이 되지 않도록) */
export function buildQuiz(id: EventId, rng: RNG, bonus = 0, count = EVENT_DEFS[id].count): QuizState {
  const picked = shuffle(EVENT_DEFS[id].pool, rng).slice(0, count);
  const questions = picked.map((q) => ({ ...q, choices: shuffle(q.choices, rng) as Question['choices'] }));
  return { questions, answers: [], bonus };
}
export const quizDone = (q: QuizState): boolean => q.answers.length >= q.questions.length;
export function answerQuiz(q: QuizState, choice: number): number {
  if (quizDone(q)) throw new Error('이미 끝난 질의');
  const pts = q.questions[q.answers.length].choices[choice].points;
  q.answers.push(choice);
  return pts;
}
export const quizMax = (q: QuizState): number => q.questions.length * 2;
/** 답변 점수 + 보너스(소통 스킬, 문서 준비 등). 최대 점수를 넘지 않는다. */
export function quizPoints(q: QuizState): number {
  const base = q.answers.reduce((a, c, i) => a + q.questions[i].choices[c].points, 0);
  return Math.min(quizMax(q), base + q.bonus);
}
export const quizRatio = (q: QuizState): number => quizPoints(q) / quizMax(q);

/** 소통 스킬 보너스: 2레벨마다 +1점 */
export const commBonus = (s: GameState): number => Math.floor(skillLevel(s.skillXp.comm) / 2);

// ---- 발표 리듬 미니게임 (진급 심사 2단계) ----
const ARROWS: readonly Facing[] = ['up', 'down', 'left', 'right'];
export const RHYTHM_ROUNDS = 8;
export const RHYTHM_WINDOW_MS = 1100;

export class RhythmGame {
  hits = 0;
  misses = 0;
  round = 0; // 지금까지 지나간 라운드 수
  arrow: Facing;
  private deadline: number;

  constructor(private rng: RNG, startMs: number, private rounds = RHYTHM_ROUNDS, private windowMs = RHYTHM_WINDOW_MS) {
    this.arrow = this.pick();
    this.deadline = startMs + windowMs;
  }

  get done(): boolean { return this.round >= this.rounds; }
  get ratio(): number { return this.hits / this.rounds; }
  /** 현재 화살표의 남은 시간 비율 (1 → 0) */
  remaining(nowMs: number): number { return Math.max(0, Math.min(1, (this.deadline - nowMs) / this.windowMs)); }

  /** 방향키 입력. 맞으면 적중, 틀리면 실패 처리하고 다음 화살표로 넘어간다. */
  press(dir: Facing, nowMs: number): 'hit' | 'miss' | null {
    if (this.done) return null;
    const ok = dir === this.arrow;
    if (ok) this.hits += 1; else this.misses += 1;
    this.advance(nowMs);
    return ok ? 'hit' : 'miss';
  }

  /** 시간이 지나면 실패로 넘어간다. 실패가 생기면 true. */
  tick(nowMs: number): boolean {
    if (this.done || nowMs < this.deadline) return false;
    this.misses += 1;
    this.advance(nowMs);
    return true;
  }

  private advance(nowMs: number): void {
    this.round += 1;
    if (this.done) return;
    this.arrow = this.pick();
    this.deadline = nowMs + this.windowMs;
  }
  private pick(): Facing { return ARROWS[Math.floor(this.rng.next() * ARROWS.length)]; }
}

// ---- 결과 반영 ----
export interface EventOutcome { success: boolean; ratio: number; lines: string[] }

/** 팀 주간회의 결과 (PLAN 9장: 성공 평판 +2 / 실패 -1, 지각이면 상사 신뢰 -3, 보상 절반) */
export function applyWeeklyResult(s: GameState, q: QuizState, clockMin: number): EventOutcome {
  const ratio = quizRatio(q);
  const fx = equipEffects(s);
  const success = ratio + fx.meetingPass >= 0.5; // 헤어 코스튬: 회의 성공률
  const late = clockMin > lateMinute(s);
  const rep = success ? (late ? 1 : 2) : -1;
  s.reputation = clampRep(s.reputation + rep);
  s.today.eventRep += rep;
  s.today.meeting = late ? 'late' : 'ontime';
  const lines = [success ? '회의를 무사히 마쳤습니다' : '회의에서 제대로 답하지 못했습니다', `평판 ${rep > 0 ? '+' : ''}${rep}`];
  if (late) { s.bossTrust = Math.max(0, s.bossTrust - 3); lines.push('지각: 상사 신뢰 -3'); }
  return { success, ratio, lines };
}

export const REPORT_BONUS_SCORE = 15;
/** 이 시각을 넘겨 회의실에 들어가면 지각 (슬랙스 효과로 늘어난다) */
export const lateMinute = (s: GameState): number => MEETING_LATE_MIN + equipEffects(s).lateWindow;
/** 상사 보고 결과 (PLAN 9장: 성공 신뢰 +5, 고과 +15 / 실패 신뢰 -5) */
export function applyReportResult(s: GameState, q: QuizState): EventOutcome {
  const ratio = quizRatio(q);
  const success = ratio >= 2 / 3;
  s.today.reportDone = true;
  const lines: string[] = [];
  if (success) {
    s.bossTrust = Math.min(100, s.bossTrust + 5);
    const score = Math.round(REPORT_BONUS_SCORE * (1 + equipEffects(s).reportScore));
    s.today.bonus += score;
    s.reportSuccess += 1;
    lines.push('보고 성공!', `상사 신뢰 +5, 오늘 고과 +${score}`);
  } else {
    s.bossTrust = Math.max(0, s.bossTrust - 5);
    lines.push('보고가 매끄럽지 못했습니다', '상사 신뢰 -5');
  }
  return { success, ratio, lines };
}
