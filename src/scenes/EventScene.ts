import Phaser from 'phaser';
import { EVENT_DEFS, GARAGE_QUESTIONS, type EventId } from '../config/events';
import { GAME_WIDTH } from '../config/constants';
import { RANK_KO } from '../config/text';
import { PROMOTION } from '../config/balance';
import { gameState, isDevRun } from '../core/GameState';
import { InputManager } from '../core/InputManager';
import { RNG } from '../core/RNG';
import {
  DRIVE_BONUS_RATIO, DRIVE_CAR_Y, DRIVE_TOTAL, DriveGame, RhythmGame, answerQuiz, applyClientResult, applyExecResult, applyReportResult, applyWeeklyResult, buildQuiz, commBonus, lateMinute, quizDone, quizMax,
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
  /** 고객사 회의 장소: room=회의실 상담 / garage=차고지 차량 시연(주행 + 질의) */
  venue?: 'room' | 'garage';
  previewDrive?: boolean;
  docDone?: boolean; // 오늘 문서 업무를 끝냈는가 (보고 보너스)
  onDone: (r: EventDone) => void;
}

type Phase = 'intro' | 'summary' | 'rhythmReady' | 'rhythm' | 'driveReady' | 'drive' | 'quiz' | 'result';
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
  private drive: DriveGame | null = null;
  private driveLast = 0;
  private driveBonus = false;
  private previewDrive = false;
  private flash: { text: string; color: string; until: number } | null = null;
  private perf = 0;
  private presentation = 0;
  private result: { success: boolean; lines: string[] } = { success: false, lines: [] };
  private finished = false;

  constructor() { super('Event'); }

  init(data: EventSceneData): void { this.data0 = data; }

  create(): void {
    const d = this.data0;
    this.phase = 'intro'; this.choice = 0; this.rhythm = null; this.drive = null; this.driveBonus = false; this.flash = null; this.finished = false;
    const bonus = commBonus(gameState) + (d.id === 'REPORT' && d.docDone ? 1 : 0);
    const def = EVENT_DEFS[d.id];
    const count = d.id === 'PROMOTION' ? 3 + Math.floor(this.rankStep() / 2) : def.count;
    const garage = d.id === 'CLIENT' && d.venue === 'garage';
    this.previewDrive = garage && isDevRun() && d.previewDrive === true;
    const pool = garage ? [...GARAGE_QUESTIONS, ...def.pool.slice(0, 2)] : def.pool;
    this.quiz = buildQuiz(d.id, new RNG(), bonus, Math.min(count, pool.length), pool);
    this.input2 = new InputManager(this);
    this.scr = new ScreenCanvas(this, 'scr_event');
    const time = this.game.loop.time;
    if (this.previewDrive) this.startDrive(time);
    this.draw(time);
    (window as unknown as { __fixOutEvent?: unknown }).__fixOutEvent = this;
  }

  private rankStep(): number { return ['RESEARCHER', 'SENIOR', 'PRINCIPAL', 'PART_LEAD', 'TEAM_LEAD', 'DIRECTOR', 'LAB_HEAD'].indexOf(gameState.rank); }

  private startDrive(time: number): void {
    this.drive = new DriveGame(new RNG());
    this.driveLast = time;
    this.phase = 'drive';
  }

  update(time: number): void {
    if (this.input2.consumePause() && this.previewDrive) {
      this.scene.start('Title');
      return;
    }
    if (this.finished) return;
    const dir = this.input2.pollMove(time);
    const action = this.input2.consumeAction();

    switch (this.phase) {
      case 'intro':
        if (action && this.data0.id === 'CLIENT' && this.data0.venue === 'garage') this.phase = 'driveReady';
        else if (action) { this.phase = this.data0.id === 'PROMOTION' ? 'summary' : 'quiz'; if (this.phase === 'summary') this.perf = performanceScore(gameState.history); }
        break;
      case 'summary':
        if (action) this.phase = 'rhythmReady';
        break;
      case 'rhythmReady':
        if (action) { this.rhythm = new RhythmGame(new RNG(), time); this.phase = 'rhythm'; }
        break;
      case 'driveReady':
        if (action) this.startDrive(time);
        break;
      case 'drive': {
        const g = this.drive!;
        if (dir === 'left') g.move(-1); else if (dir === 'right') g.move(1);
        g.update(Math.min(time - this.driveLast, 100));
        this.driveLast = time;
        if (g.done) {
          this.driveBonus = g.ratio >= DRIVE_BONUS_RATIO;
          if (this.driveBonus) this.quiz.bonus += 1;
          this.phase = 'quiz'; this.choice = 0;
        }
        break;
      }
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
    else if (d.id === 'CLIENT') this.result = applyClientResult(gameState, this.quiz, d.clockMin ?? 0);
    else if (d.id === 'EXEC') this.result = applyExecResult(gameState, this.quiz, d.clockMin ?? 0);
    else if (d.id === 'REPORT') this.result = applyReportResult(gameState, this.quiz);
    if (d.id === 'CLIENT' && d.venue === 'garage' && this.drive) {
      this.result = { ...this.result, lines: [`시연 주행: 장애물 ${this.drive.passed}/${this.drive.total} 회피${this.driveBonus ? ' (답변 보너스 +1)' : ''}`, ...this.result.lines] };
    }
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
    if (this.previewDrive) this.scene.start('Title');
    else if (this.data0.overlay) { this.scene.stop(); this.scene.resume('Office'); }
    else if (gameState.rank === 'DIVISION_HEAD') this.scene.start('End', { kind: 'ending' }); // 본부장 진급 = 엔딩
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
        if (this.data0.id === 'CLIENT') c.text(this.data0.venue === 'garage' ? '(차고지: 시연 차량을 보여 주며 이야기합니다)' : '(회의실: 자리에 앉아 협의합니다)', 16, 130, '#a5f3fc', 9);
        if (this.data0.id === 'REPORT' && this.data0.docDone) c.text('(오늘 보고서 문서를 미리 끝내 둬서 답변이 한결 수월합니다)', 16, 110, '#86efac', 9);
        if (['WEEKLY', 'CLIENT', 'EXEC'].includes(this.data0.id) && (this.data0.clockMin ?? 0) > lateMinute(gameState)) c.text('(지각입니다: 보상이 줄고 상사 신뢰가 떨어집니다)', 16, 110, '#fb923c', 9);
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
      case 'driveReady':
        c.text('차량 시연 주행', 16, 40, '#93c5fd');
        c.text('좌/우 방향키로 차선을 바꿔 장애물을 피하세요.', 16, 70, '#e5e7eb');
        c.text(`장애물 ${DRIVE_TOTAL}개 중 ${Math.round(DRIVE_BONUS_RATIO * 100)}% 이상 피하면 질의 답변에 보너스가 붙습니다.`, 16, 88, '#e5e7eb');
        c.textRight('Space: 주행 시작', GAME_WIDTH - 8, 252, '#facc15', 9);
        break;
      case 'drive': {
        const g = this.drive!;
        const RX = 150, RW = 180, RY = 36, RH = 206, LW = RW / 3;
        c.rect(RX, RY, RW, RH, '#374151');
        const off = Math.floor((time / 6) % 20);
        for (let i = 1; i < 3; i++) for (let y = RY - 20 + off; y < RY + RH; y += 20) if (y >= RY && y + 10 <= RY + RH) c.rect(RX + i * LW - 1, y, 2, 10, '#e5e7eb');
        for (const o of g.obstacles) {
          const y = RY + Math.round(o.y * RH);
          if (y >= RY && y + 20 <= RY + RH) c.rect(RX + o.lane * LW + 14, y, 32, 20, o.resolved ? '#7c2d12' : '#f97316');
        }
        const carY = RY + Math.round(DRIVE_CAR_Y * RH);
        c.rect(RX + g.lane * LW + 17, carY - 10, 26, 34, gameState.gender === 'F' ? '#f472b6' : '#3b82f6').rect(RX + g.lane * LW + 21, carY - 4, 18, 8, '#bfdbfe');
        c.text(`회피 ${g.passed}   충돌 ${g.hits}`, 16, 40, '#e5e7eb');
        c.textRight(`${Math.min(g.spawned, g.total)}/${g.total}`, GAME_WIDTH - 16, 40, '#9ca3af');
        if (this.previewDrive) c.text('좌/우: 차선 변경     Esc: 타이틀', 8, 252, '#94a3b8', 9);
        break;
      }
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
