import Phaser from 'phaser';
import type { Grade } from '../config/balance';
import { DAILY_STIPEND } from '../config/balance';
import { GAME_WIDTH } from '../config/constants';
import { RANK_KO } from '../config/text';
import { InputManager } from '../core/InputManager';
import { advanceDay, gameState } from '../core/GameState';
import { money, signed } from '../core/format';
import type { DailyResult } from '../systems/EvaluationSystem';
import { ScreenCanvas } from '../ui/ScreenCanvas';

const GRADE_COLOR: Record<Grade, string> = { S: '#facc15', A: '#4ade80', B: '#60a5fa', C: '#fb923c', D: '#ef4444' };
const MAX_LINES = 5;

/** 퇴근 정산 화면: 완료/상사 처리 목록, 점수, 등급, 평판 변동, 진급 진행도 */
export class DayResultScene extends Phaser.Scene {
  private input2!: InputManager;
  private result!: DailyResult;

  constructor() { super('DayResult'); }

  init(data: { result: DailyResult }): void { this.result = data.result; }

  create(): void {
    this.input2 = new InputManager(this);
    this.draw(new ScreenCanvas(this, 'scr_result'));
    (window as unknown as { __fixOutResult?: unknown }).__fixOutResult = this.result;
  }

  update(): void {
    if (this.input2.consumeAction()) {
      advanceDay(gameState);
      this.scene.start('Prep');
    }
    this.input2.consumePause();
  }

  private draw(c: ScreenCanvas): void {
    const r = this.result;
    c.clear('#1b2a41');
    c.text(`${r.day}일차 퇴근 정산`, 8, 6, '#facc15', 14);
    c.textRight(RANK_KO[r.rank], GAME_WIDTH - 8, 8, '#9ca3af');
    c.rect(8, 26, GAME_WIDTH - 16, 1, '#475569');

    c.text('완료한 업무', 8, 32, '#4ade80', 9).text('상사가 가져간 업무', 170, 32, '#f87171', 9);
    const list = (lines: { label: string; amount: number }[], x: number, color: string): void => {
      lines.slice(0, MAX_LINES).forEach((l, i) => c.text(`${l.label} ${signed(l.amount)}`, x, 46 + i * 16, color));
      if (lines.length > MAX_LINES) c.text(`외 ${lines.length - MAX_LINES}건`, x, 46 + MAX_LINES * 16, '#9ca3af', 9);
      if (lines.length === 0) c.text('없음', x, 46, '#64748b');
    };
    list(r.completed, 8, '#bbf7d0');
    list(r.taken, 170, '#fecaca');
    if (r.unfinished.length) c.text(`미완료 ${r.unfinished.length}건 (감점 없음)`, 8, 128, '#9ca3af', 9);

    c.rect(8, 142, 300, 1, '#475569');
    c.text(`점수 ${r.earned} - ${r.penalty} = ${r.net}`, 8, 148, '#e5e7eb');
    c.text(`기대 점수 ${r.target}     달성률 ${Math.round(r.rate * 100)}%`, 8, 164, '#e5e7eb');
    c.text(`평판 ${Math.round(r.repBefore)} > ${Math.round(r.repAfter)} (${signed(Math.round(r.repDelta))})`, 8, 180, '#e5e7eb');
    const promo = r.streakNeeded === null ? '-' : `${r.streakAfter}/${r.streakNeeded}일 (평판 ${r.repNeeded} 이상)`;
    c.text(`진급 연속일 ${promo}`, 8, 196, '#93c5fd');
    c.text(`상사 신뢰 ${signed(r.trustDelta)}     내일 팀 예산 +${money(DAILY_STIPEND)}`, 8, 214, '#9ca3af', 9);
    if (r.interview) c.text('면담: 상사가 할 말이 있다고 합니다 (하루 3건 이상 대행)', 8, 228, '#f87171', 9);

    // 등급 박스
    const boxX = 340, boxW = 126;
    c.rect(boxX, 36, boxW, 126, '#0f172a');
    c.textCenter('오늘의 등급', 42, '#9ca3af', 9, boxX + boxW / 2);
    c.big(r.grade, boxX + boxW / 2, 70, GRADE_COLOR[r.grade]);

    c.textRight('Space: 다음 날로', GAME_WIDTH - 8, 252, '#facc15', 9);
    c.refresh();
  }
}
