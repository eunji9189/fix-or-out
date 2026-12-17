import Phaser from 'phaser';
import { PROMOTION, RESOURCE_PRICE, UNUSED_RESOURCES, rankIndex, yearOf } from '../config/balance';
import { DOOR_EVENT_KO, INTELLIGENCE_KO, INTEL_MAX_LEVEL, SKILL_KO, doorEvent } from '../config/growth';
import { GAME_WIDTH } from '../config/constants';
import { RANK_KO, RESOURCE_KO } from '../config/text';
import { InputManager } from '../core/InputManager';
import { adjustCart, applyPurchase, cartTotal, emptyCart, gameState, isDevRun, type Cart } from '../core/GameState';
import { money } from '../core/format';
import { RESOURCE_KEYS, SKILL_KEYS, type ResourceKey } from '../model/Player';
import { pushSave } from '../systems/CloudSystem';
import { saveGame } from '../systems/SaveSystem';
import { toFor } from '../systems/SubordinateSystem';
import { carryCapFor, intelLevel, intelUnlocked, isBurnout, promotionStatus, skillLevel } from '../systems/ProgressionSystem';
import { ScreenCanvas } from '../ui/ScreenCanvas';

/** 위/아래로 줄을 옮긴다: 리소스 줄들 > 채용·Store 줄(좌/우로 고름) > 출근하기 */
type Row = ResourceKey | 'SIDE' | 'GO';
const ROWS: Row[] = [...RESOURCE_KEYS, 'SIDE', 'GO'];
/** BTNS 안의 위치 */
const GO_BTN = 0;
const SIDE_BTNS = [1, 2] as const;
const BTNS = [
  { label: '출근하기', scene: 'Office', x: 8, y: 218, w: 228, h: 24, color: '#16a34a' },
  { label: '부하 채용', scene: 'Hire', x: 14, y: 120, w: 216, h: 17, color: '#2563eb' },
  { label: 'Store', scene: 'Store', x: 250, y: 120, w: 216, h: 17, color: '#2563eb' },
] as const;
/** 채용/Store 화면에 다녀와도 장바구니가 유지되도록 모듈에 보관한다 */
let carryCart: Cart | null = null;
const NAV_REPEAT_MS = 90;

/** 출근 준비 화면 (08:30): 팀 예산으로 리소스를 구매하고 근무를 시작한다. 키보드 조작. */
export class PrepScene extends Phaser.Scene {
  private input2!: InputManager;
  private scr!: ScreenCanvas;
  private cart: Cart = emptyCart();
  private row = 0;
  private side = 0; // 0: 부하 채용, 1: Store
  private lastNav = 0;

  constructor() { super('Prep'); }

  create(): void {
    if (!isDevRun()) {
      saveGame(gameState); void pushSave(gameState); // 매일 출근 준비 화면에서 자동 저장
    }
    this.cart = carryCart && cartTotal(carryCart) <= gameState.teamBudget ? carryCart : emptyCart(); // 채용으로 예산이 줄었으면 비운다
    carryCart = null;
    this.row = 0; this.side = 0;
    this.input2 = new InputManager(this);
    this.scr = new ScreenCanvas(this, 'scr_prep');
    BTNS.forEach(({ x, y, w, h }, index) => {
      this.add.zone(x, y, w, h).setOrigin(0)
        .setInteractive({ useHandCursor: true }).on('pointerdown', () => this.open(index));
    });
    this.draw();
    (window as unknown as { __fixOutState?: unknown }).__fixOutState = gameState;
  }

  update(time: number): void {
    if (this.input2.consumePause() && isDevRun()) {
      this.scene.start('Title');
      return;
    }
    const dir = this.input2.pollMove(time);
    if (dir && time - this.lastNav >= NAV_REPEAT_MS) {
      this.lastNav = time;
      if (dir === 'up') this.row = (this.row + ROWS.length - 1) % ROWS.length;
      else if (dir === 'down') this.row = (this.row + 1) % ROWS.length;
      else {
        const r = ROWS[this.row];
        if (r === 'SIDE') this.side = dir === 'right' ? 1 : 0;
        else if (r === 'GO') { /* 한 개뿐이라 좌/우는 무시 */ }
        else this.cart = adjustCart(this.cart, r, dir === 'right' ? 1 : -1, gameState.teamBudget);
      }
      this.draw();
    }
    if (this.input2.consumeAction()) {
      const r = ROWS[this.row];
      if (r === 'GO') this.open(GO_BTN);
      else if (r === 'SIDE') this.open(SIDE_BTNS[this.side]);
    }
  }

  private open(index: number): void {
    const { scene } = BTNS[index];
    if (scene === 'Office') applyPurchase(gameState, this.cart);
    else carryCart = this.cart;
    this.scene.start(scene);
  }

  /** 테두리 패널 (제목 줄 포함) */
  private panel(c: ScreenCanvas, x: number, y: number, w: number, h: number, title: string, color: string): void {
    c.rect(x, y, w, h, '#16233a').rect(x, y, w, 1, color).rect(x, y + h - 1, w, 1, '#334155').rect(x, y, 1, h, '#334155').rect(x + w - 1, y, 1, h, '#334155');
    c.text(title, x + 6, y + 4, color, 9);
  }

  private button(c: ScreenCanvas, x: number, y: number, w: number, h: number, label: string, sel: boolean, on: string): void {
    c.rect(x, y, w, h, sel ? on : '#334155');
    c.text(`${sel ? '> ' : '   '}${label}`, x + 6, y + Math.floor((h - 11) / 2), '#ffffff');
  }

  private draw(): void {
    const s = gameState;
    const c = this.scr.clear('#1b2a41');
    const total = cartTotal(this.cart);
    const promo = PROMOTION[s.rank];
    const cur = ROWS[this.row];
    c.text(`${s.day}일차  ${RANK_KO[s.rank]}  ${s.playerName}`, 8, 6, '#facc15', 14);
    c.textRight(`${yearOf(s.day)}년차   08:30 출근 준비`, GAME_WIDTH - 8, 8, '#9ca3af');
    c.text(`평판 ${Math.round(s.reputation)}/100    진급 연속일 ${s.streakDays}/${promo?.days ?? '-'}    상사 신뢰 ${s.bossTrust}`, 8, 26, '#e5e7eb');

    // 왼쪽: 팀 예산으로 쓰는 영역 (리소스 구매 + 부하 채용)
    this.panel(c, 8, 40, 228, 100, `팀 예산 ${money(s.teamBudget)}`, '#86efac');
    c.textRight(`부하 ${s.subs.length}/${toFor(s)}명`, 230, 44, '#a5f3fc', 9);
    c.text('리소스', 18, 56, '#9ca3af', 9).text('보유', 98, 56, '#9ca3af', 9).text('구매', 130, 56, '#9ca3af', 9).text('비용', 176, 56, '#9ca3af', 9);
    RESOURCE_KEYS.forEach((k, i) => {
      const y = 68 + i * 13;
      const sel = ROWS[this.row] === k;
      const dim = UNUSED_RESOURCES.includes(k);
      const col = sel ? '#ffffff' : dim ? '#64748b' : '#cbd5e1';
      if (sel) c.rect(12, y - 2, 220, 13, '#334155');
      if (sel) c.text('>', 13, y, '#facc15');
      c.text(RESOURCE_KO[k], 18, y, col);
      c.text(String(s.resources[k]), 102, y, col);
      c.text(`${sel ? '<' : '  '} ${this.cart[k]} ${sel ? '>' : ''}`, 122, y, sel ? '#facc15' : col);
      c.text(money(this.cart[k] * RESOURCE_PRICE[k]), 172, y, col);
    });
    c.text(`합계 ${money(total)}`, 18, 108, '#e5e7eb', 9);
    c.textRight(`잔액 ${money(s.teamBudget - total)}`, 230, 108, '#9ca3af', 9);

    // 오른쪽 위: 스탯 (체력/스트레스/지능 + 스킬)
    this.panel(c, 244, 40, 228, 62, '스탯', '#93c5fd');
    c.text(`체력 ${Math.round(s.stamina)}/${s.maxStamina}`, 252, 54, s.stamina < 50 ? '#fb923c' : '#e5e7eb', 9);
    c.text(`스트레스 ${s.stress}${isBurnout(s) ? ' (번아웃)' : ''}`, 252, 65, isBurnout(s) ? '#f87171' : '#e5e7eb', 9);
    const il = intelLevel(s.intelXp);
    if (intelUnlocked(s)) c.text(`${INTELLIGENCE_KO} Lv${il}${il >= INTEL_MAX_LEVEL ? ' MAX' : ''} (${s.intelXp})`, 252, 76, '#c4b5fd', 9).text(`동시에 ${carryCapFor(s)}개 들기`, 252, 87, '#c4b5fd', 9);
    else c.text(`${INTELLIGENCE_KO} 잠김 (선임연구원부터)`, 252, 76, '#64748b', 9);
    SKILL_KEYS.forEach((k, i) => c.text(`${SKILL_KO[k]} Lv${skillLevel(s.skillXp[k])} (${s.skillXp[k]})`, 360, 54 + i * 11, '#93c5fd', 9));

    // 오른쪽 가운데: 개인 돈으로 이용하는 Store
    this.panel(c, 244, 104, 228, 36, `내 돈 ${money(s.money)}`, '#fcd34d');

    // 왼쪽 아래: 오늘 일정 + 출근하기
    c.text('오늘 일정', 8, 148, '#9ca3af', 9);
    const plans: string[] = [];
    const de = doorEvent(s.day, rankIndex(s.rank));
    if (de === 'CLIENT') plans.push('10:00 고객사 방문 (찾아온 고객에게 말 걸기)');
    else if (de) plans.push(`10:00 ${DOOR_EVENT_KO[de]} (위쪽 문)`);
    if (rankIndex(s.rank) >= rankIndex('SENIOR')) plans.push('상사 보고 가능 (상사 자리)');
    if (plans.length === 0) plans.push('예정된 일정 없음');
    plans.forEach((p, i) => c.text(p, 8, 161 + i * 12, '#cbd5e1', 9));

    // 오른쪽 아래: 다음 진급 조건
    const ps = promotionStatus(s);
    if (ps.next) {
      c.text(`다음 진급: ${RANK_KO[ps.next]}`, 244, 148, '#facc15', 9);
      ps.checks.forEach((ck, i) => c.text(`${ck.ok ? 'O' : 'X'} ${ck.label} ${ck.cur !== '-' ? `(${ck.cur})` : ''}`, 244, 161 + i * 11, ck.ok ? '#86efac' : '#94a3b8', 9));
    } else c.text('최고 직급입니다', 244, 148, '#facc15', 9);
    BTNS.forEach(({ label, x, y, w, h, color }, index) => {
      const sel = index === GO_BTN ? cur === 'GO' : cur === 'SIDE' && SIDE_BTNS[this.side] === index;
      this.button(c, x, y, w, h, label, sel, color);
    });
    c.text('위/아래: 선택     좌/우: 수량 조절 · 채용/Store 고르기     Space: 확인', 8, 254, '#64748b', 9);
    if (isDevRun()) c.textRight('Esc: 타이틀', GAME_WIDTH - 8, 254, '#94a3b8', 9);
    c.refresh();
  }
}
