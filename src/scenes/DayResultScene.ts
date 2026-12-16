import Phaser from 'phaser';
import type { Grade } from '../config/balance';
import { SKILL_KO } from '../config/growth';
import { SKILL_KEYS } from '../model/Player';
import { GAME_WIDTH } from '../config/constants';
import { RANK_KO } from '../config/text';
import { gameState } from '../core/GameState';
import { promotionStatus } from '../systems/ProgressionSystem';
import { daysToOut, isOut, isWarned } from '../systems/SaveSystem';
import { InputManager } from '../core/InputManager';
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
      this.scene.start(isOut(gameState) ? 'End' : 'AfterWork', { kind: 'out' });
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
    const bonus = r.bonus ? ` + 보고 ${r.bonus}` : '';
    c.text(`점수 ${r.earned}${bonus} - ${r.penalty} = ${r.net}`, 8, 148, '#e5e7eb');
    c.text(`기대 점수 ${r.target}${r.burnout ? ' (번아웃)' : ''}     달성률 ${Math.round(r.rate * 100)}%`, 8, 164, r.burnout ? '#fb923c' : '#e5e7eb');
    const ev = r.eventRep ? `  (회의 ${signed(r.eventRep)})` : '';
    c.text(`평판 ${Math.round(r.repBefore)} > ${Math.round(r.repAfter)} (${signed(Math.round(r.repDelta))})${ev}`, 8, 180, '#e5e7eb');
    const promo = r.streakNeeded === null ? '-' : `${r.streakAfter}/${r.streakNeeded}일 (평판 ${r.repNeeded} 이상)`;
    const lack = promotionStatus(gameState).checks.slice(1).filter((k) => !k.ok);
    if (r.streakNeeded !== null && lack.length > 0) c.text(`진급 연속일 ${promo}  부족: ${lack.map((k) => `${k.label}(${k.cur})`).join(', ')}`, 8, 196, '#fbbf24', 9);
    else c.text(`진급 연속일 ${promo}`, 8, 196, '#93c5fd');
    c.text(`상사 신뢰 ${signed(r.trustDelta)}`, 8, 214, '#9ca3af', 9);
    const bg = r.settle?.budget;
    if (bg) {
      if (bg.amount === 0) c.text(`내일 팀 예산: 지급 없음! (${r.grade}등급은 예산이 나오지 않습니다)`, 100, 214, '#f87171', 9);
      else c.text(`내일 팀 예산 +${money(bg.amount)} (${r.grade}등급 x${bg.mul})`, 100, 214, bg.mul >= 1 ? '#86efac' : '#fb923c', 9);
    }
    if (r.interview) c.text('면담: 상사가 할 말이 있다고 합니다 (하루 3건 이상 대행)', 8, 228, '#f87171', 9);
    const st = r.settle;
    if (st?.missedMeeting) c.text('팀 주간회의 불참: 평판 -1, 상사 신뢰 -3', 8, 240, '#f87171', 9);
    if (st?.salary) {
      const pct = Math.round(st.salary.pct * 100);
      c.text(`월급날! +${money(st.salary.amount)} (성과급 ${signed(pct)}%)`, 8, 240, '#86efac', 9);
    }

    if (isOut(gameState)) c.text('평판 부족이 이어져 권고사직이 결정되었습니다...', 8, 252, '#ef4444', 9);
    else if (isWarned(gameState)) c.text(`권고사직 경고! 평판 10 미만, ${daysToOut(gameState)}일 안에 회복하지 못하면 Out`, 8, 252, '#ef4444', 9);

    // 성장: 오늘 얻은 스킬 XP와 레벨 업
    if (st) {
      c.text('오늘의 성장', 316, 170, '#93c5fd', 9);
      const gained = SKILL_KEYS.filter((k) => st.skillGains[k]);
      gained.forEach((k, i) => c.text(`${SKILL_KO[k]} +${st.skillGains[k]}${st.levelUps.includes(k) ? '  레벨 업!' : ''}`, 316, 184 + i * 12, st.levelUps.includes(k) ? '#facc15' : '#cbd5e1', 9));
      if (gained.length === 0) c.text('얻은 경험치 없음', 316, 184, '#64748b', 9);
      if (st.delegated) c.text(`부하가 ${st.delegated}건 끝까지 처리`, 316, 184 + (Math.max(1, gained.length) + (st.eduDone ? 1 : 0)) * 12, '#a5f3fc', 9);
      if (st.eduDone) c.text(`교육 ${st.eduDone}건 이수`, 316, 184 + Math.max(1, gained.length) * 12, '#86efac', 9);
    }

    // 등급 박스
    const boxX = 340, boxW = 126;
    c.rect(boxX, 36, boxW, 126, '#0f172a');
    c.textCenter('오늘의 등급', 42, '#9ca3af', 9, boxX + boxW / 2);
    c.big(r.grade, boxX + boxW / 2, 70, GRADE_COLOR[r.grade]);

    c.textRight('Space: 퇴근 후 활동으로', GAME_WIDTH - 8, 252, '#facc15', 9);
    c.refresh();
  }
}
