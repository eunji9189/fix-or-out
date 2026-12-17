import Phaser from 'phaser';
import { PROMOTION, RESOURCE_PRICE, UNUSED_RESOURCES, rankIndex, yearOf } from '../config/balance';
import { DOOR_EVENT_KO, SKILL_KO, doorEvent } from '../config/growth';
import { GAME_WIDTH } from '../config/constants';
import { RANK_KO, RESOURCE_KO } from '../config/text';
import { InputManager } from '../core/InputManager';
import { adjustCart, applyPurchase, cartTotal, emptyCart, gameState, type Cart } from '../core/GameState';
import { money } from '../core/format';
import { RESOURCE_KEYS, SKILL_KEYS, type ResourceKey } from '../model/Player';
import { saveGame } from '../systems/SaveSystem';
import { toFor } from '../systems/SubordinateSystem';
import { isBurnout, promotionStatus, skillLevel } from '../systems/ProgressionSystem';
import { ScreenCanvas } from '../ui/ScreenCanvas';

type Row = ResourceKey | 'BTN';
const ROWS: Row[] = [...RESOURCE_KEYS, 'BTN'];
/** 맨 아래 버튼 줄: 좌/우로 고른다 */
const BTNS = ['출근하기', '부하 채용', '옷가게'] as const;
/** 채용/옷가게 화면에 다녀와도 장바구니가 유지되도록 모듈에 보관한다 */
let carryCart: Cart | null = null;
const NAV_REPEAT_MS = 90;

/** 출근 준비 화면 (08:30): 팀 예산으로 리소스를 구매하고 근무를 시작한다. 키보드 조작. */
export class PrepScene extends Phaser.Scene {
  private input2!: InputManager;
  private scr!: ScreenCanvas;
  private cart: Cart = emptyCart();
  private row = 0;
  private btn = 0;
  private lastNav = 0;

  constructor() { super('Prep'); }

  create(): void {
    saveGame(gameState); // 매일 출근 준비 화면에서 자동 저장
    this.cart = carryCart && cartTotal(carryCart) <= gameState.teamBudget ? carryCart : emptyCart(); // 채용으로 예산이 줄었으면 비운다
    carryCart = null;
    this.row = 0; this.btn = 0;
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
        if (r === 'BTN') this.btn = (this.btn + (dir === 'right' ? 1 : BTNS.length - 1)) % BTNS.length;
        else this.cart = adjustCart(this.cart, r, dir === 'right' ? 1 : -1, gameState.teamBudget);
      }
      this.draw();
    }
    if (this.input2.consumeAction() && ROWS[this.row] === 'BTN') {
      if (this.btn === 0) { applyPurchase(gameState, this.cart); this.scene.start('Office'); }
      else { carryCart = this.cart; this.scene.start(this.btn === 1 ? 'Hire' : 'Wardrobe'); }
    }
    this.input2.consumePause();
  }

  private draw(): void {
    const s = gameState;
    const c = this.scr.clear('#1b2a41');
    const total = cartTotal(this.cart);
    const promo = PROMOTION[s.rank];
    c.text(`${s.day}일차  ${RANK_KO[s.rank]}  ${s.playerName}`, 8, 6, '#facc15', 14);
    c.textRight(`${yearOf(s.day)}년차   08:30 출근 준비`, GAME_WIDTH - 8, 8, '#9ca3af');
    c.text(`평판 ${Math.round(s.reputation)}/100    진급 연속일 ${s.streakDays}/${promo?.days ?? '-'}    상사 신뢰 ${s.bossTrust}`, 8, 28, '#e5e7eb');
    c.text(`팀 예산 ${money(s.teamBudget)}`, 8, 44, '#86efac');
    c.text(`부하 ${s.subs.length}/${toFor(s)}명`, 200, 46, '#a5f3fc', 9);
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
    BTNS.forEach((label, i) => {
      const sel = ROWS[this.row] === 'BTN' && this.btn === i;
      c.rect(8 + i * 100, 198, 94, 22, sel ? (i === 0 ? '#16a34a' : '#2563eb') : '#334155');
      c.text(`${sel ? '> ' : '   '}${label}`, 16 + i * 100, 203, '#ffffff');
    });

    // 가운데 아래: 오늘 일정
    c.text('오늘 일정', 140, 153, '#9ca3af', 9);
    const plans: string[] = [];
    const de = doorEvent(s.day, rankIndex(s.rank));
    if (de === 'CLIENT') plans.push('10:00 고객사 방문 (찾아온 고객에게 말 걸기)');
    else if (de) plans.push(`10:00 ${DOOR_EVENT_KO[de]} (위쪽 문)`);
    if (rankIndex(s.rank) >= rankIndex('SENIOR')) plans.push('상사 보고 가능 (상사 자리)');
    if (plans.length === 0) plans.push('예정된 일정 없음');
    plans.forEach((p, i) => c.text(p, 140, 167 + i * 12, '#cbd5e1', 9));

    // 오른쪽 아래: 다음 진급 조건
    const ps = promotionStatus(s);
    if (ps.next) {
      c.text(`다음 진급: ${RANK_KO[ps.next]}`, 318, 153, '#facc15', 9);
      ps.checks.forEach((ck, i) => c.text(`${ck.ok ? 'O' : 'X'} ${ck.label} ${ck.cur !== '-' ? `(${ck.cur})` : ''}`, 318, 167 + i * 12, ck.ok ? '#86efac' : '#94a3b8', 9));
    } else c.text('최고 직급입니다', 318, 153, '#facc15', 9);
    c.text('위/아래: 선택     좌/우: 수량 조절 / 버튼 고르기     Space: 확인', 8, 254, '#64748b', 9);
    c.refresh();
  }
}
