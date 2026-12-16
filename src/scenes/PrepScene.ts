import Phaser from 'phaser';
import { PROMOTION, RESOURCE_PRICE, UNUSED_RESOURCES } from '../config/balance';
import { GAME_WIDTH } from '../config/constants';
import { RANK_KO, RESOURCE_KO } from '../config/text';
import { InputManager } from '../core/InputManager';
import { adjustCart, applyPurchase, cartTotal, emptyCart, gameState, type Cart } from '../core/GameState';
import { money } from '../core/format';
import { RESOURCE_KEYS, type ResourceKey } from '../model/Player';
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
    c.textRight('08:30 출근 준비', GAME_WIDTH - 8, 8, '#9ca3af');
    c.text(`평판 ${Math.round(s.reputation)}/100    진급 연속일 ${s.streakDays}/${promo?.days ?? '-'}    상사 신뢰 ${s.bossTrust}`, 8, 28, '#e5e7eb');
    c.text(`팀 예산 ${money(s.teamBudget)}`, 8, 44, '#86efac');

    c.rect(8, 62, GAME_WIDTH - 16, 1, '#475569');
    c.text('리소스', 22, 67, '#9ca3af', 9).text('보유', 210, 67, '#9ca3af', 9).text('구매', 280, 67, '#9ca3af', 9).text('비용', 370, 67, '#9ca3af', 9);
    RESOURCE_KEYS.forEach((k, i) => {
      const y = 82 + i * 20;
      const sel = ROWS[this.row] === k;
      const dim = UNUSED_RESOURCES.includes(k);
      const col = sel ? '#ffffff' : dim ? '#64748b' : '#cbd5e1';
      if (sel) c.rect(8, y - 3, GAME_WIDTH - 16, 18, '#334155');
      if (sel) c.text('>', 11, y, '#facc15');
      c.text(RESOURCE_KO[k] + (dim ? ' (추후 사용)' : ''), 22, y, col);
      c.text(String(s.resources[k]), 210, y, col);
      c.text(`${sel ? '<' : '  '} ${this.cart[k]} ${sel ? '>' : ''}`, 270, y, sel ? '#facc15' : col);
      c.text(money(this.cart[k] * RESOURCE_PRICE[k]), 370, y, col);
    });

    c.rect(8, 168, GAME_WIDTH - 16, 1, '#475569');
    c.text(`합계 ${money(total)}      구매 후 잔액 ${money(s.teamBudget - total)}`, 8, 174, '#e5e7eb');
    const startSel = ROWS[this.row] === 'START';
    c.rect(8, 194, 180, 22, startSel ? '#16a34a' : '#334155');
    c.text(startSel ? '> 출근하기' : '   출근하기', 16, 199, '#ffffff');

    c.text('오늘 일정', 210, 196, '#9ca3af', 9);
    c.text('예정된 일정 없음', 210, 208, '#cbd5e1', 9);
    c.text('위/아래: 선택     좌/우: 수량 조절     출근하기에서 Space: 시작', 8, 254, '#64748b', 9);
    c.refresh();
  }
}
