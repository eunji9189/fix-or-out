/** 회의/보고/진급 심사 이벤트 로직 (PLAN 9장). 질의응답 퀴즈, 발표 리듬 미니게임, 결과 반영. */
import type { Facing } from '../config/assets';
import { TEAM_BUDGET_BASE } from '../config/balance';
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
export function buildQuiz(id: EventId, rng: RNG, bonus = 0, count = EVENT_DEFS[id].count, pool: readonly Question[] = EVENT_DEFS[id].pool): QuizState {
  const picked = shuffle(pool, rng).slice(0, count);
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

// ---- 차량 시연 주행 (고객사 회의 차고지 버전) ----
export const DRIVE_LANES = 3;
export const DRIVE_TOTAL = 5; // 장애물 수
export const DRIVE_SPEED = 0.45; // 화면 높이 대비 초당 이동량
export const DRIVE_SPAWN_MS = 1000;
export const DRIVE_CAR_Y = 0.82; // 차량의 세로 위치 (0 위, 1 아래)
export const DRIVE_BONUS_RATIO = 0.8; // 목표 달성도(score)가 이 비율 이상이면 질의 답변 보너스 +1

/** 3차선 장애물 피하기. 좌/우로 차선을 바꿔 장애물을 피한다. 시간은 외부에서 dt로 흘려 준다. */
export class DriveGame {
  lane = 1;
  obstacles: { lane: number; y: number; resolved: boolean }[] = [];
  hits = 0;
  passed = 0;
  spawned = 0;
  private acc = DRIVE_SPAWN_MS; // 시작하자마자 첫 장애물이 나온다

  /** 이번 주행의 목표: 장애물 total개 중 goalAvoid개는 피하고 나머지(1~3개)는 일부러 부딪힌다 (충돌 시험) */
  readonly goalAvoid: number;

  constructor(private rng: RNG, readonly total = DRIVE_TOTAL) {
    this.goalAvoid = total - (1 + Math.floor(rng.next() * Math.min(3, total - 1)));
  }
  get goalHits(): number { return this.total - this.goalAvoid; }
  get goalMet(): boolean { return this.passed === this.goalAvoid && this.hits === this.goalHits; }
  /** 목표 달성도 0~1: 피한 수가 목표에서 벗어난 만큼 깎인다 (정확히 맞추면 1) */
  get score(): number { return Math.max(0, 1 - Math.abs(this.passed - this.goalAvoid) / this.total); }

  get done(): boolean { return this.spawned >= this.total && this.obstacles.length === 0; }
  get ratio(): number { return this.passed / this.total; }
  move(dir: -1 | 1): void { this.lane = Math.max(0, Math.min(DRIVE_LANES - 1, this.lane + dir)); }

  update(dtMs: number): void {
    this.acc += dtMs;
    if (this.spawned < this.total && this.acc >= DRIVE_SPAWN_MS) {
      this.acc -= DRIVE_SPAWN_MS;
      this.obstacles.push({ lane: Math.floor(this.rng.next() * DRIVE_LANES), y: 0, resolved: false });
      this.spawned += 1;
    }
    for (const o of this.obstacles) {
      o.y += (DRIVE_SPEED * dtMs) / 1000;
      if (!o.resolved && o.y >= DRIVE_CAR_Y) {
        o.resolved = true;
        if (o.lane === this.lane) this.hits += 1; else this.passed += 1;
      }
    }
    this.obstacles = this.obstacles.filter((o) => o.y < 1.1);
  }
}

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

/** 문 이벤트 공통: 지각 판정과 참석 기록 */
function door(s: GameState, clockMin: number): boolean {
  const late = clockMin > lateMinute(s);
  s.today.meeting = late ? 'late' : 'ontime';
  if (late) s.bossTrust = Math.max(0, s.bossTrust - 3);
  return late;
}
const addRep = (s: GameState, n: number): void => { s.reputation = clampRep(s.reputation + n); s.today.eventRep += n; };

export const CLIENT_BONUS_SCORE = 20;
/** 고객사 회의 (PLAN 9장): 성공 평판 +4, 고과 +20 / 실패 평판 -2. 지각이면 보상 절반, 상사 신뢰 -3 */
export function applyClientResult(s: GameState, q: QuizState, clockMin: number): EventOutcome {
  const ratio = quizRatio(q);
  const success = ratio + equipEffects(s).meetingPass >= 0.6;
  const late = door(s, clockMin);
  const lines: string[] = [];
  if (success) {
    const rep = late ? 2 : 4; const score = Math.round((late ? CLIENT_BONUS_SCORE / 2 : CLIENT_BONUS_SCORE) * (1 + equipEffects(s).reportScore));
    addRep(s, rep); s.today.bonus += score; s.clientSuccess += 1;
    lines.push('고객사와 합의를 이끌어 냈습니다', `평판 +${rep}, 오늘 고과 +${score}`);
  } else { addRep(s, -2); lines.push('고객사의 신뢰를 얻지 못했습니다', '평판 -2'); }
  if (late) lines.push('지각: 상사 신뢰 -3');
  return { success, ratio, lines };
}

export const EXEC_BUDGET_MUL = 2;
/** 경영진 회의 (PLAN 9장): 성공 팀 예산 +기본액 x2, 평판 +3 / 실패 평판 -1 */
export function applyExecResult(s: GameState, q: QuizState, clockMin: number): EventOutcome {
  const ratio = quizRatio(q);
  const success = ratio + equipEffects(s).meetingPass >= 0.6;
  const late = door(s, clockMin);
  const lines: string[] = [];
  if (success) {
    const extra = TEAM_BUDGET_BASE[s.rank] * EXEC_BUDGET_MUL * (late ? 0.5 : 1);
    s.teamBudget += extra; s.execSuccess += 1; addRep(s, late ? 1 : 3);
    lines.push('조직 전체 관점의 결정을 인정받았습니다', `팀 예산 +${Math.round(extra).toLocaleString('en-US')}원, 평판 +${late ? 1 : 3}`);
  } else { addRep(s, -1); lines.push('결정이 설득력이 부족했습니다', '평판 -1'); }
  if (late) lines.push('지각: 상사 신뢰 -3');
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
