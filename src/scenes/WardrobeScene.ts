import Phaser from 'phaser';
import { GAME_WIDTH } from '../config/constants';
import { EFFECT_CAP, EFFECT_KO, ITEMS, MINUTE_EFFECTS, SLOT_KO, SLOTS, type EffectKind } from '../config/items';
import { RANK_KO } from '../config/text';
import { gameState } from '../core/GameState';
import { InputManager } from '../core/InputManager';
import { money } from '../core/format';
import { buyBlockedReason, buyItem, equipEffects, isEquipped, isOwned, isUnlocked, toggleEquip } from '../systems/WardrobeSystem';
import { ScreenCanvas } from '../ui/ScreenCanvas';

const NAV_MS = 100;

/** 옷장/코스튬 상점 (PLAN 12.3): 개인 돈으로 사고 입는다. 효과는 종류별로 합계 +15%까지만 적용된다. */
export class WardrobeScene extends Phaser.Scene {
  private input2!: InputManager;
  private scr!: ScreenCanvas;
  private row = 0;
  private msg = '';
  private lastNav = 0;

  constructor() { super('Wardrobe'); }

  create(): void {
    this.row = 0; this.msg = '';
    this.input2 = new InputManager(this);
    this.scr = new ScreenCanvas(this, 'scr_wardrobe');
    this.draw();
    (window as unknown as { __fixOutWardrobe?: unknown }).__fixOutWardrobe = this;
  }

  update(time: number): void {
    const dir = this.input2.pollMove(time);
    if (dir && (dir === 'up' || dir === 'down') && time - this.lastNav >= NAV_MS) {
      this.lastNav = time;
      this.row = (this.row + (dir === 'down' ? 1 : ITEMS.length)) % (ITEMS.length + 1);
      this.draw();
    }
    if (this.input2.consumeAction()) this.confirm();
    if (this.input2.consumePause()) this.scene.start('Prep');
  }

  private confirm(): void {
    if (this.row === ITEMS.length) { this.scene.start('Prep'); return; }
    const it = ITEMS[this.row];
    if (!isOwned(gameState, it.id)) {
      const why = buyBlockedReason(gameState, it);
      if (why) this.msg = why;
      else { buyItem(gameState, it.id); toggleEquip(gameState, it.id); this.msg = `${it.label} 구매! 바로 입었습니다`; }
    } else this.msg = toggleEquip(gameState, it.id) ? `${it.label} 착용` : `${it.label} 벗음`;
    this.draw();
  }

  private effectText(id: string): string {
    const it = ITEMS.find((x) => x.id === id)!;
    return (Object.entries(it.effects) as [EffectKind, number][]).map(([k, v]) => `${EFFECT_KO[k]} ${MINUTE_EFFECTS.includes(k) ? `+${v}분` : `+${Math.round(v * 100)}%`}`).join(', ');
  }

  private draw(): void {
    const s = gameState;
    const c = this.scr.clear('#1f2a3a');
    c.text('옷장 / 코스튬 상점', 8, 6, '#facc15', 14);
    c.textRight(`내 돈 ${money(s.money)}`, GAME_WIDTH - 8, 8, '#86efac');
    c.rect(8, 26, GAME_WIDTH - 16, 1, '#475569');

    ITEMS.forEach((it, i) => {
      const y = 32 + i * 15;
      const sel = this.row === i;
      const owned = isOwned(s, it.id);
      const locked = !owned && !isUnlocked(s, it);
      if (sel) c.rect(8, y - 2, 300, 14, '#334155');
      const col = locked ? '#64748b' : sel ? '#ffffff' : '#cbd5e1';
      c.text(`${sel ? '>' : ' '} ${SLOT_KO[it.slots[0]]}`, 10, y, '#93c5fd', 9);
      c.text(it.label, 68, y, col, 9);
      const state = isEquipped(s, it.id) ? '착용 중' : owned ? '보유' : locked ? `${RANK_KO[it.unlock]}부터` : money(it.price);
      c.textRight(state, 304, y, isEquipped(s, it.id) ? '#4ade80' : owned ? '#fde68a' : col, 9);
    });
    const backY = 32 + ITEMS.length * 15;
    if (this.row === ITEMS.length) c.rect(8, backY - 2, 300, 14, '#16a34a');
    c.text(`${this.row === ITEMS.length ? '>' : ' '} 돌아가기`, 10, backY, '#ffffff', 9);

    // 오른쪽: 지금 입은 옷과 효과 합계
    c.rect(314, 32, 1, 200, '#475569');
    c.text('지금 입은 옷', 322, 32, '#9ca3af', 9);
    SLOTS.forEach((sl, i) => {
      const id = s.equipped[sl];
      c.text(`${SLOT_KO[sl]}: ${id ? ITEMS.find((x) => x.id === id)!.label : '-'}`, 322, 46 + i * 12, id ? '#e5e7eb' : '#64748b', 9);
    });
    c.text(`효과 합계 (비율은 최대 +${EFFECT_CAP * 100}%)`, 322, 112, '#9ca3af', 9);
    const fx = equipEffects(s);
    const act = (Object.keys(fx) as EffectKind[]).filter((k) => fx[k] > 0);
    act.forEach((k, i) => c.text(`${EFFECT_KO[k]} ${MINUTE_EFFECTS.includes(k) ? `+${fx[k]}분` : `+${Math.round(fx[k] * 100)}%`}`, 322, 126 + i * 12, '#86efac', 9));
    if (act.length === 0) c.text('효과 없음', 322, 126, '#64748b', 9);

    const cur = ITEMS[this.row];
    if (cur) c.text(`${cur.label}: ${this.effectText(cur.id)}${cur.slots.length > 1 ? ' (상의+하의 함께)' : ''}`, 8, 230, '#a5f3fc', 9);
    if (this.msg) c.text(this.msg, 8, 242, '#fde68a', 9);
    c.text('위/아래: 선택     Space: 구매 / 착용 / 벗기     Esc: 돌아가기', 8, 254, '#64748b', 9);
    c.refresh();
  }
}
