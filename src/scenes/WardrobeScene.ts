import Phaser from 'phaser';
import { CHAR_W, GAME_WIDTH } from '../config/constants';
import { EFFECT_CAP, EFFECT_KO, ITEMS, MINUTE_EFFECTS, SLOT_KO, SLOTS, type EffectKind, type Item } from '../config/items';
import { RANK_KO } from '../config/text';
import { gameState, type GameState } from '../core/GameState';
import { InputManager } from '../core/InputManager';
import { drawCharFrame, lookWithOutfit, playerLook } from '../core/PixelArt';
import { money } from '../core/format';
import { buyBlockedReason, buyItem, equipEffects, isEquipped, isOwned, isUnlocked, itemsForSlot, outfitItems, toggleEquip, tryOnItem } from '../systems/WardrobeSystem';
import { ScreenCanvas } from '../ui/ScreenCanvas';
import { setTouchKeys } from '../ui/TouchControls';

const NAV_MS = 100;
const VISIBLE_ROWS = 4;
const DEPARTMENTS = [
  ...SLOTS.map((slot) => ({
    label: SLOT_KO[slot],
    items: itemsForSlot(slot).filter((it) => it.slots.length === 1),
  })),
  { label: '세트', items: ITEMS.filter((it) => it.slots.length > 1 && !it.gachaOnly) },
  { label: '뽑기', items: ITEMS.filter((it) => it.gachaOnly) },
];

const GOLD = '#f6cd8c';
const LILAC = '#d8bbff';
const MUTED = '#a0aac2';

function effectLabel(kind: EffectKind, value: number): string {
  const bonus = MINUTE_EFFECTS.includes(kind) ? `+${value}분` : `+${Math.round(value * 100)}%`;
  return `${EFFECT_KO[kind]} ${bonus}`;
}

export class WardrobeScene extends Phaser.Scene {
  private input2!: InputManager;
  private scr!: ScreenCanvas;
  private tab = 0;
  private row = 0;
  private firstRow = 0;
  private fitting: GameState['equipped'] | null = null;
  private pendingPurchase: Item | null = null;
  private msg = '';
  private lastNav = -Infinity;

  constructor() { super('Wardrobe'); }

  create(): void {
    setTouchKeys([{ label: 'R 초기화', key: 'R' }, { label: 'H 머리', key: 'H' }]); // 모바일: 키보드 전용 키를 버튼으로
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => setTouchKeys([]));
    this.tab = 0;
    this.row = 0;
    this.firstRow = 0;
    this.fitting = null;
    this.pendingPurchase = null;
    this.msg = '';
    this.lastNav = -Infinity;
    this.input2 = new InputManager(this);
    this.scr = new ScreenCanvas(this, 'scr_wardrobe');
    this.draw();
    (window as unknown as { __fixOutWardrobe?: unknown }).__fixOutWardrobe = this;
  }

  private get items() { return DEPARTMENTS[this.tab].items; }

  update(time: number): void {
    if (this.pendingPurchase) {
      if (this.input2.consumePause()) this.closePurchase();
      else if (this.input2.consumeAction()) this.confirmPurchase(this.pendingPurchase);
      return;
    }
    if (this.input2.consumePause()) {
      this.scene.start('Store');
      return;
    }

    let redraw = false;
    const dir = time - this.lastNav >= NAV_MS ? this.input2.pollMove(time) : null;
    if (dir) {
      this.lastNav = time;
      this.msg = '';
      redraw = true;
      if (dir === 'left' || dir === 'right') {
        const count = DEPARTMENTS.length;
        this.tab = (this.tab + (dir === 'right' ? 1 : count - 1)) % count;
        this.row = 0;
        this.firstRow = 0;
      } else {
        const count = this.items.length;
        this.row = (this.row + (dir === 'down' ? 1 : count - 1)) % count;
        this.firstRow = Math.min(this.row, Math.max(this.firstRow, this.row - VISIBLE_ROWS + 1));
      }
    }

    if (dir) {
      // 선택만 옮겨도 바로 미리 입어보기에 반영 (저장된 착용 상태 + 현재 상품만)
      const it = this.items[this.row];
      this.fitting = tryOnItem(gameState.equipped, it);
    }

    const key = this.input2.consumeKey();
    if (key === 'H') {
      gameState.costumeOwnHair = !gameState.costumeOwnHair;
      this.msg = `뽑기 코스튬 머리: ${gameState.costumeOwnHair ? '내 머리' : '코스튬 전용 머리'}`;
      redraw = true;
    }
    if (key === 'R' && this.fitting) {
      this.fitting = null;
      this.msg = '피팅을 초기화했습니다';
      redraw = true;
    }

    if (this.input2.consumeAction()) {
      this.selectItem();
      redraw = true;
    }
    if (redraw) this.draw();
  }

  private selectItem(): void {
    const it = this.items[this.row];
    if (!isOwned(gameState, it.id)) {
      const why = buyBlockedReason(gameState, it);
      if (why) this.msg = why;
      else this.pendingPurchase = it;
      return;
    }
    const worn = toggleEquip(gameState, it.id);
    this.fitting = null;
    this.msg = `${it.label} ${worn ? '착용' : '벗음'}`;
  }

  private confirmPurchase(it: Item): void {
    const why = buyBlockedReason(gameState, it);
    if (why) this.msg = why;
    else {
      buyItem(gameState, it.id);
      toggleEquip(gameState, it.id);
      this.fitting = null;
      this.msg = `${it.label} 구매 및 착용`;
    }
    this.closePurchase();
  }

  private closePurchase(): void {
    this.pendingPurchase = null;
    this.input2.reset();
    this.draw();
  }

  private draw(): void {
    const s = gameState;
    const c = this.scr.clear('#171c2d');
    c.text('Store / 코스튬', 12, 8, GOLD, 14);
    c.textRight(`내 돈 ${money(s.money)}`, GAME_WIDTH - 12, 10, '#a6e7c1');

    DEPARTMENTS.forEach(({ label }, i) => {
      const x = 12 + i * 66;
      const selected = i === this.tab;
      c.rect(x, 31, 60, 20, selected ? '#51436d' : '#232b40');
      if (selected) c.rect(x, 49, 60, 2, LILAC);
      c.textCenter(label, 36, selected ? '#f7eeff' : MUTED, 11, x + 30);
    });

    this.drawItems();
    this.drawFittingRoom();

    c.rect(12, 184, 456, 49, '#20273b');
    c.text(`착용 효과 합계 (비율 최대 +${EFFECT_CAP * 100}%)`, 19, 189, MUTED, 9);
    const effects = (Object.entries(equipEffects(s)) as [EffectKind, number][]).filter(([, value]) => value > 0);
    if (effects.length === 0) c.text('적용 중인 효과 없음', 19, 200, MUTED, 7);
    effects.forEach(([kind, value], i) => {
      c.text(effectLabel(kind, value), 19 + Math.floor(i / 4) * 150, 199 + (i % 4) * 8, '#a6e7c1', 7);
    });

    if (this.msg) c.text(this.msg, 12, 238, GOLD, 9);
    c.rect(12, 251, 456, 1, '#343d56');
    c.text('좌우 파츠   상하 상품(자동 미리보기)   R 초기화   Space 구매/착용/벗기   Esc Store', 12, 256, '#c3cce0', 9);
    if (this.pendingPurchase) this.drawPurchase(this.pendingPurchase);
    c.refresh();
  }

  private drawPurchase(it: Item): void {
    const c = this.scr;
    c.rect(0, 0, c.w, c.h, 'rgba(12, 15, 26, 0.75)');
    c.rect(106, 85, 268, 100, '#20273b');
    c.rect(106, 85, 268, 2, GOLD);
    c.textCenter('구매하시겠습니까?', 98, '#f7eeff', 14);
    c.textCenter(it.label, 120, '#f7eeff', 11);
    c.textCenter(money(it.price), 137, GOLD, 11);
    c.textCenter('Space 구매 확인   Esc 취소', 161, MUTED, 9);
  }

  private drawItems(): void {
    const c = this.scr;
    const s = gameState;
    c.rect(12, 58, 254, 120, '#20273b');
    this.items.slice(this.firstRow, this.firstRow + VISIBLE_ROWS).forEach((it, i) => {
      const y = 62 + i * 16;
      const selected = this.firstRow + i === this.row;
      const worn = isEquipped(s, it.id);
      const owned = isOwned(s, it.id);
      const locked = !owned && !isUnlocked(s, it);
      c.rect(16, y, 246, 15, selected ? '#383751' : '#252e43');
      if (selected) c.rect(16, y, 2, 15, LILAC);
      c.text(it.label, 23, y + 3, selected ? '#fff6ff' : MUTED, 9);
      const status = worn ? '착용 중' : owned ? '보유' : it.gachaOnly ? '뽑기 전용' : locked ? `${RANK_KO[it.unlock]}부터` : money(it.price);
      c.textRight(status, 256, y + 3, worn ? '#a6e7c1' : locked ? MUTED : GOLD, 9);
    });

    const it = this.items[this.row];
    c.rect(19, 128, 240, 1, '#343d56');
    c.text(it.label, 19, 134, '#f7eeff', 9);
    c.textRight(it.gachaOnly ? '뽑기 전용' : money(it.price), 257, 134, GOLD, 9);
    (Object.entries(it.effects) as [EffectKind, number][]).forEach(([kind, value], i) => {
      c.text(effectLabel(kind, value), 19, 147 + i * 11, '#a6e7c1', 9);
    });
    if (it.slots.length > 1) c.textRight(it.slots.length > 2 ? '상의 + 하의 + 신발' : '상의 + 하의', 257, 147, MUTED, 9);
    if (this.items.length > VISIBLE_ROWS) {
      c.textRight(`${this.row + 1} / ${this.items.length}`, 257, 165, MUTED, 9);
    }
  }

  private drawFittingRoom(): void {
    const c = this.scr;
    const s = gameState;
    const base = playerLook(s.gender, s.baseHair);
    c.rect(274, 58, 194, 120, '#20273b');
    c.rect(280, 64, 88, 96, '#293249');
    c.rect(374, 64, 88, 96, '#352d4a');
    c.textCenter('현재 착용', 69, MUTED, 9, 324);
    c.textCenter('미리 입어보기', 69, LILAC, 9, 418);
    c.paint((ctx) => {
      const scale = 2; // 24x32 -> 48x64
      drawCharFrame(ctx, lookWithOutfit(base, outfitItems(s.equipped), s.costumeOwnHair), 'down', 0, 324 - CHAR_W * scale / 2, 84, scale);
      drawCharFrame(ctx, lookWithOutfit(base, outfitItems(this.fitting ?? s.equipped), s.costumeOwnHair), 'down', 0, 418 - CHAR_W * scale / 2, 84, scale);
    });
    const costumeShown = outfitItems(this.fitting ?? s.equipped).some((it) => it.gachaOnly);
    const caption = costumeShown ? `H 머리: ${s.costumeOwnHair ? '내 머리' : '전용 머리'}` : this.fitting ? '피팅 중  /  R 초기화' : '상품을 고르면 바로 표시';
    c.textCenter(caption, 165, LILAC, 9, 371);
  }
}
