import Phaser from 'phaser';
import { PROMOTION, RESOURCE_PRICE, UNUSED_RESOURCES, rankIndex, yearOf } from '../config/balance';
import { SKILL_KO, meetingDay } from '../config/growth';
import { GAME_WIDTH } from '../config/constants';
import { RANK_KO, RESOURCE_KO } from '../config/text';
import { InputManager } from '../core/InputManager';
import { adjustCart, applyPurchase, cartTotal, emptyCart, gameState, type Cart } from '../core/GameState';
import { money } from '../core/format';
import { RESOURCE_KEYS, SKILL_KEYS, type ResourceKey } from '../model/Player';
import { isBurnout, promotionStatus, skillLevel } from '../systems/ProgressionSystem';
import { ScreenCanvas } from '../ui/ScreenCanvas';

type Row = ResourceKey | 'START';
const ROWS: Row[] = [...RESOURCE_KEYS, 'START'];
const NAV_REPEAT_MS = 90;

/** 출근 준비 화면 (08:30): 팀 예산으로 리소스를 구매하고 근무를 시작한다. 키보드 조작. */
export class PrepScene extends Phaser.Scene {
  private input2!: InputManager;
  private scr!: ScreenCanvas;
  private cart: Cart = emptyCart();
  private row = 0;
  private lastNav = 0;

  constructor() { super('Prep'); }

  create(): void {
    this.cart = emptyCart();
    this.row = 0;
    this.input2 = new InputManager(this);
    this.scr = new ScreenCanvas(this, 'scr_prep');
    this.draw();
    (window as unknown as { __fixOutState?: unknown }).__fixOutState = gameState;
  }

  update(time: number): void {
    const dir = this.input2.pollMove(time);
    if (dir && time - this.lastNav >= NAV_REPEAT_MS) {
      this.lastNav = time;
      if (dir === 'up') this.row = (this.row + ROWS.length - 1) % ROWS.length;
      else if (dir === 'down') this.row = (this.row + 1) % ROWS.length;
      else {
        const r = ROWS[this.row];
        if (r !== 'START') this.cart = adjustCart(this.cart, r, dir === 'right' ? 1 : -1, gameState.teamBudget);
      }
      this.draw();
    }
    if (this.input2.consumeAction() && ROWS[this.row] === 'START') {
      applyPurchase(gameState, this.cart);
      this.scene.start('Office');
    }
    this.input2.consumePause();
  }

  private draw(): void {
    const s = gameState;
    const c = this.scr.clear('#1b2a41');
    const total = cartTotal(this.cart);
    const promo = PROMOTION[s.rank];
    c.text(`${s.day}일차  ${RANK_KO[s.rank]}`, 8, 6, '#facc15', 14);
    c.textRight(`${yearOf(s.day)}년차   08:30 출근 준비`, GAME_WIDTH - 8, 8, '#9ca3af');
    c.text(`평판 ${Math.round(s.reputation)}/100    진급 연속일 ${s.streakDays}/${promo?.days ?? '-'}    상사 신뢰 ${s.bossTrust}`, 8, 28, '#e5e7eb');
    c.text(`팀 예산 ${money(s.teamBudget)}`, 8, 44, '#86efac');
    c.textRight(`내 돈 ${money(s.money)}`, GAME_WIDTH - 8, 44, '#86efac');

    // 왼쪽: 리소스 구매
    c.rect(8, 62, GAME_WIDTH - 16, 1, '#475569');
    c.text('리소스', 22, 67, '#9ca3af', 9).text('보유', 130, 67, '#9ca3af', 9).text('구매', 180, 67, '#9ca3af', 9).text('비용', 250, 67, '#9ca3af', 9);
    RESOURCE_KEYS.forEach((k, i) => {
      const y = 80 + i * 16;
      const sel = ROWS[this.row] === k;
      const dim = UNUSED_RESOURCES.includes(k);
      const col = sel ? '#ffffff' : dim ? '#64748b' : '#cbd5e1';
      if (sel) c.rect(8, y - 2, 296, 15, '#334155');
      if (sel) c.text('>', 11, y, '#facc15');
      c.text(RESOURCE_KO[k], 22, y, col);
      c.text(String(s.resources[k]), 130, y, col);
      c.text(`${sel ? '<' : '  '} ${this.cart[k]} ${sel ? '>' : ''}`, 170, y, sel ? '#facc15' : col);
      c.text(money(this.cart[k] * RESOURCE_PRICE[k]), 250, y, col);
    });

    // 오른쪽 위: 컨디션과 스킬
    c.rect(310, 62, 1, 86, '#475569');
    c.text(`체력 ${Math.round(s.stamina)}/${s.maxStamina}`, 318, 67, s.stamina < 50 ? '#fb923c' : '#e5e7eb', 9);
    c.text(`스트레스 ${s.stress}${isBurnout(s) ? ' (번아웃)' : ''}`, 318, 79, isBurnout(s) ? '#f87171' : '#e5e7eb', 9);
    SKILL_KEYS.forEach((k, i) => c.text(`${SKILL_KO[k]} Lv${skillLevel(s.skillXp[k])} (${s.skillXp[k]})`, 318, 94 + i * 12, '#93c5fd', 9));

    c.rect(8, 148, GAME_WIDTH - 16, 1, '#475569');
    c.text(`합계 ${money(total)}`, 8, 153, '#e5e7eb');
    c.text(`잔액 ${money(s.teamBudget - total)}`, 8, 167, '#9ca3af', 9);
    const startSel = ROWS[this.row] === 'START';
    c.rect(8, 186, 120, 22, startSel ? '#16a34a' : '#334155');
    c.text(startSel ? '> 출근하기' : '   출근하기', 16, 191, '#ffffff');

    // 가운데 아래: 오늘 일정
    c.text('오늘 일정', 140, 153, '#9ca3af', 9);
    const plans: string[] = [];
    if (meetingDay(s.day)) plans.push('10:00 팀 주간회의 (위쪽 문)');
    if (rankIndex(s.rank) >= rankIndex('SENIOR')) plans.push('상사 보고 가능 (상사 자리)');
    if (plans.length === 0) plans.push('예정된 일정 없음');
    plans.forEach((p, i) => c.text(p, 140, 167 + i * 12, '#cbd5e1', 9));

    // 오른쪽 아래: 다음 진급 조건
    const ps = promotionStatus(s);
    if (ps.next) {
      c.text(`다음 진급: ${RANK_KO[ps.next]}`, 318, 153, '#facc15', 9);
      ps.checks.forEach((ck, i) => c.text(`${ck.ok ? 'O' : 'X'} ${ck.label} ${ck.cur !== '-' ? `(${ck.cur})` : ''}`, 318, 167 + i * 12, ck.ok ? '#86efac' : '#94a3b8', 9));
    } else c.text('최고 직급입니다', 318, 153, '#facc15', 9);
    c.text('위/아래: 선택     좌/우: 수량 조절     출근하기에서 Space: 시작', 8, 254, '#64748b', 9);
    c.refresh();
  }
}
