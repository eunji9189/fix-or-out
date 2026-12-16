import Phaser from 'phaser';
import { EVENT_DEFS, type EventId } from '../config/events';
import { GAME_WIDTH } from '../config/constants';
import { RANK_KO } from '../config/text';
import { PROMOTION } from '../config/balance';
import { gameState } from '../core/GameState';
import { InputManager } from '../core/InputManager';
import { RNG } from '../core/RNG';
import {
  RhythmGame, answerQuiz, applyReportResult, applyWeeklyResult, buildQuiz, commBonus, lateMinute, quizDone, quizMax,
  quizPoints, quizRatio, type QuizState,
} from '../systems/EventSystem';
import { performanceScore, promotionScore, resolvePromotion } from '../systems/ProgressionSystem';
import { equipEffects } from '../systems/WardrobeSystem';
import { ScreenCanvas } from '../ui/ScreenCanvas';

export interface EventDone { id: EventId; success: boolean; lines: string[] }
export interface EventSceneData {
  id: EventId;
  /** true: 근무 화면 위에 띄웠다가 돌아간다 / false: 단독 화면(진급 심사) */
  overlay: boolean;
  clockMin?: number; // 게임 시각 (회의 지각 판정)
  docDone?: boolean; // 오늘 문서 업무를 끝냈는가 (보고 보너스)
  onDone: (r: EventDone) => void;
}

type Phase = 'intro' | 'summary' | 'rhythmReady' | 'rhythm' | 'quiz' | 'result';
const NAV_MS = 120;

/**
 * 이벤트 화면 (M4 회의실 프레임워크 + 진급 심사): 대화 > (발표 리듬) > 질의응답 > 결과.
 * 팀 주간회의 / 상사 보고 / 진급 심사가 이 씬 하나를 같이 쓴다.
 */
export class EventScene extends Phaser.Scene {
  private data0!: EventSceneData;
  private input2!: InputManager;
  private scr!: ScreenCanvas;
  private phase: Phase = 'intro';
  private quiz!: QuizState;
  private choice = 0;
  private lastNav = 0;
  private rhythm: RhythmGame | null = null;
  private flash: { text: string; color: string; until: number } | null = null;
  private perf = 0;
  private presentation = 0;
  private result: { success: boolean; lines: string[] } = { success: false, lines: [] };
  private finished = false;

  constructor() { super('Event'); }

  init(data: EventSceneData): void { this.data0 = data; }

  create(): void {
    const d = this.data0;
    this.phase = 'intro'; this.choice = 0; this.rhythm = null; this.flash = null; this.finished = false;
    const bonus = commBonus(gameState) + (d.id === 'REPORT' && d.docDone ? 1 : 0);
    const def = EVENT_DEFS[d.id];
    const count = d.id === 'PROMOTION' ? 3 + Math.floor(this.rankStep() / 2) : def.count;
    this.quiz = buildQuiz(d.id, new RNG(), bonus, Math.min(count, def.pool.length));
    this.input2 = new InputManager(this);
    this.scr = new ScreenCanvas(this, 'scr_event');
    this.draw(0);
    (window as unknown as { __fixOutEvent?: unknown }).__fixOutEvent = this;
  }

  private rankStep(): number { return ['RESEARCHER', 'SENIOR', 'PRINCIPAL', 'PART_LEAD', 'TEAM_LEAD', 'DIRECTOR', 'LAB_HEAD'].indexOf(gameState.rank); }

  update(time: number): void {
    this.input2.consumePause();
    if (this.finished) return;
    const dir = this.input2.pollMove(time);
    const action = this.input2.consumeAction();

    switch (this.phase) {
      case 'intro':
        if (action) { this.phase = this.data0.id === 'PROMOTION' ? 'summary' : 'quiz'; if (this.phase === 'summary') this.perf = performanceScore(gameState.history); }
        break;
      case 'summary':
        if (action) this.phase = 'rhythmReady';
        break;
      case 'rhythmReady':
        if (action) { this.rhythm = new RhythmGame(new RNG(), time); this.phase = 'rhythm'; }
        break;
      case 'rhythm': {
        const r = this.rhythm!;
        if (dir === 'up' || dir === 'down' || dir === 'left' || dir === 'right') {
          const res = r.press(dir, time);
          if (res) this.flash = { text: res === 'hit' ? '좋아요!' : '아차...', color: res === 'hit' ? '#4ade80' : '#f87171', until: time + 350 };
        }
        if (r.tick(time)) this.flash = { text: '늦었어요', color: '#fb923c', until: time + 350 };
        if (r.done) { this.presentation = Math.round(r.ratio * 100); this.phase = 'quiz'; this.choice = 0; }
        break;
      }
      case 'quiz':
        if (dir && (dir === 'up' || dir === 'down') && time - this.lastNav >= NAV_MS) {
          this.lastNav = time;
          this.choice = (this.choice + (dir === 'down' ? 1 : 2)) % 3;
        }
        if (action) {
          answerQuiz(this.quiz, this.choice);
          this.choice = 0;
          if (quizDone(this.quiz)) { this.settle(time); this.phase = 'result'; }
        }
        break;
      case 'result':
        if (action) this.finish();
        break;
    }
    if (this.flash && time > this.flash.until) this.flash = null;
    this.draw(time);
  }

  /** 결과를 계산해서 게임 상태에 반영한다 */
  private settle(_time: number): void {
    const d = this.data0;
    if (d.id === 'WEEKLY') this.result = applyWeeklyResult(gameState, this.quiz, d.clockMin ?? 0);
    else if (d.id === 'REPORT') this.result = applyReportResult(gameState, this.quiz);
    else {
      const quizScore = Math.min(100, Math.round(quizRatio(this.quiz) * 100 * (1 + equipEffects(gameState).promoScore)));
      const score = promotionScore(this.perf, this.presentation, quizScore);
      const from = gameState.rank;
      const r = resolvePromotion(gameState, score);
      const lines = [
        `실적 ${this.perf}  발표 ${this.presentation}  질의 ${quizScore}  종합 ${score}점 (합격선 ${r.cutoff})`,
        r.passed ? `${RANK_KO[from]} > ${RANK_KO[r.newRank!]} 진급!` : `불합격: ${PROMOTION[from]!.cooldown}일 뒤에 다시 심사를 받을 수 있습니다`,
      ];
      this.result = { success: r.passed, lines };
    }
  }

  private finish(): void {
    this.finished = true;
    this.data0.onDone({ id: this.data0.id, success: this.result.success, lines: this.result.lines });
    if (this.data0.overlay) { this.scene.stop(); this.scene.resume('Office'); }
    else this.scene.start('Prep'); // 진급 심사는 끝나면 출근 준비 화면으로
  }

  // ---- 그리기 ----
  private draw(time: number): void {
    const def = EVENT_DEFS[this.data0.id];
    const c = this.scr.clear('#1b2a41');
    c.text(def.title, 8, 6, '#facc15', 14);
    c.textRight(def.speaker, GAME_WIDTH - 8, 8, '#9ca3af');
    c.rect(8, 26, GAME_WIDTH - 16, 1, '#475569');

    switch (this.phase) {
      case 'intro':
        def.intro.forEach((l, i) => c.text(l, 16, 50 + i * 20, '#e5e7eb'));
        if (this.data0.id === 'REPORT' && this.data0.docDone) c.text('(오늘 보고서 문서를 미리 끝내 둬서 답변이 한결 수월합니다)', 16, 110, '#86efac', 9);
        if (this.data0.id === 'WEEKLY' && (this.data0.clockMin ?? 0) > lateMinute(gameState)) c.text('(지각입니다: 보상이 줄고 상사 신뢰가 떨어집니다)', 16, 110, '#fb923c', 9);
        c.textRight('Space: 계속', GAME_WIDTH - 8, 252, '#facc15', 9);
        break;
      case 'summary': {
        c.text('1단계: 실적 요약 (비중 40%)', 16, 40, '#93c5fd');
        gameState.history.slice(-5).forEach((r, i) => c.text(`${r.day}일차  ${r.grade}  (달성률 ${Math.round(r.rate * 100)}%)`, 16, 64 + i * 16, '#e5e7eb'));
        if (gameState.history.length === 0) c.text('기록이 없습니다', 16, 64, '#9ca3af');
        c.text(`실적 점수 ${this.perf}점`, 16, 156, '#facc15');
        c.textRight('Space: 계속', GAME_WIDTH - 8, 252, '#facc15', 9);
        break;
      }
      case 'rhythmReady':
        c.text('2단계: 발표 (비중 30%)', 16, 40, '#93c5fd');
        c.text('화면에 나오는 방향키를 제시간에 누르세요.', 16, 70, '#e5e7eb');
        c.text('총 8번, 틀리거나 늦으면 점수가 깎입니다.', 16, 88, '#e5e7eb');
        c.textRight('Space: 발표 시작', GAME_WIDTH - 8, 252, '#facc15', 9);
        break;
      case 'rhythm': {
        const r = this.rhythm!;
        c.text('2단계: 발표', 16, 40, '#93c5fd');
        c.textRight(`${Math.min(r.round + 1, 8)}/8   적중 ${r.hits}`, GAME_WIDTH - 8, 40, '#e5e7eb');
        c.rect(150, 90, 180, 90, '#0f172a');
        if (!r.done) c.arrow(r.arrow, 240, 135, 56, '#facc15');
        const w = Math.round(180 * r.remaining(time));
        c.rect(150, 190, 180, 6, '#334155').rect(150, 190, w, 6, w < 60 ? '#ef4444' : '#22c55e');
        if (this.flash) c.textCenter(this.flash.text, 210, this.flash.color);
        break;
      }
      case 'quiz': {
        const q = this.quiz.questions[Math.min(this.quiz.answers.length, this.quiz.questions.length - 1)];
        const n = Math.min(this.quiz.answers.length + 1, this.quiz.questions.length);
        c.text(`질의 ${n}/${this.quiz.questions.length}`, 16, 36, '#93c5fd');
        c.text(q.prompt, 16, 58, '#ffffff');
        q.choices.forEach((ch, i) => {
          const sel = i === this.choice;
          if (sel) c.rect(8, 88 + i * 40 - 4, GAME_WIDTH - 16, 30, '#334155');
          c.text(`${sel ? '>' : ' '} ${i + 1}. ${ch.text}`, 14, 88 + i * 40 + 4, sel ? '#ffffff' : '#9ca3af');
        });
        c.text('위/아래: 선택     Space: 대답', 8, 252, '#64748b', 9);
        break;
      }
      case 'result': {
        const big = this.result.success ? '#4ade80' : '#f87171';
        const promo = this.data0.id === 'PROMOTION';
        c.textCenter(this.result.success ? (promo ? '합격' : '성공') : (promo ? '불합격' : '아쉬움'), 44, big, 14);
        if (this.data0.id !== 'PROMOTION') c.textCenter(`답변 점수 ${quizPoints(this.quiz)}/${quizMax(this.quiz)}`, 70, '#e5e7eb');
        this.result.lines.forEach((l, i) => c.textCenter(l, 98 + i * 20, '#e5e7eb'));
        c.textRight('Space: 확인', GAME_WIDTH - 8, 252, '#facc15', 9);
        break;
      }
    }
    c.refresh();
  }
}
