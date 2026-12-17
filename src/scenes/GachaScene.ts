import Phaser from 'phaser';
import { CHAR_W, GAME_WIDTH } from '../config/constants';
import { GACHA_COST, GACHA_DUP_REFUND } from '../config/gacha';
import { EFFECT_KO, MINUTE_EFFECTS, type EffectKind } from '../config/items';
import { gameState } from '../core/GameState';
import { InputManager } from '../core/InputManager';
import { drawCharFrame, lookWithOutfit, playerLook } from '../core/PixelArt';
import { money } from '../core/format';
import { gachaBlockedReason, gachaPool, pullGacha, type GachaResult } from '../systems/GachaSystem';
import { equipItem, isEquipped, isOwned, outfitItems, tryOnItem } from '../systems/WardrobeSystem';
import { ScreenCanvas } from '../ui/ScreenCanvas';

const GOLD = '#f6cd8c';
const LILAC = '#d8bbff';
const MUTED = '#a0aac2';
const REVEAL_MS = 700;

const pct = (rate: number): string => `${Math.round(rate * 1000) / 10}%`;

/** 코스튬 뽑기: 개인 돈으로 한 번에 하나씩 뽑는다. 결과는 보유 목록에 들어가고 E로 바로 입을 수 있다. */
export class GachaScene extends Phaser.Scene {
  private controls!: InputManager;
  private scr!: ScreenCanvas;
  private result: GachaResult | null = null;
  private revealAt = 0; // 이 시각까지는 뽑는 중 연출
  private rolling = false;
  private msg = '';
  private pulls = 0;

  constructor() { super('Gacha'); }

  create(): void {
    this.result = null;
    this.rolling = false;
    this.msg = '';
    this.pulls = 0;
    this.controls = new InputManager(this);
    this.scr = new ScreenCanvas(this, 'scr_gacha');
    this.draw(0);
    (window as unknown as { __fixOutGacha?: unknown }).__fixOutGacha = this;
  }

  update(time: number): void {
    if (this.rolling) {
      if (time >= this.revealAt) { this.rolling = false; this.controls.reset(); }
      this.draw(time);
      return;
    }
    if (this.controls.consumePause()) {
      this.scene.start('Store');
      return;
    }
    let redraw = false;
    if (this.controls.consumeAction()) { this.pull(time); redraw = true; }
    const key = this.controls.consumeKey();
    if (key === 'E' && this.result) { this.wear(); redraw = true; }
    if (redraw) this.draw(time);
  }

  private pull(time: number): void {
    const why = gachaBlockedReason(gameState);
    if (why) { this.msg = why; return; }
    this.result = pullGacha(gameState);
    this.pulls += 1;
    this.msg = '';
    this.rolling = true;
    this.revealAt = time + REVEAL_MS;
  }

  private wear(): void {
    const it = this.result!.item;
    if (isEquipped(gameState, it.id)) { this.msg = '이미 착용 중입니다'; return; }
    equipItem(gameState, it.id);
    this.msg = `${it.label} 착용`;
  }

  private draw(time: number): void {
    const s = gameState;
    const c = this.scr.clear('#171c2d');
    c.text('Store / 코스튬 뽑기', 12, 8, GOLD, 14);
    c.textRight(`내 돈 ${money(s.money)}`, GAME_WIDTH - 12, 10, '#a6e7c1');
    c.rect(12, 30, GAME_WIDTH - 24, 1, '#343d56');

    // ---- 확률표 ----
    const pool = gachaPool();
    const specials = pool.filter((e) => e.special);
    const cheap = pool.filter((e) => !e.special);
    c.rect(12, 38, 210, 200, '#20273b');
    c.text('확률 안내', 19, 43, LILAC, 11);
    specials.forEach((e, i) => {
      const y = 62 + i * 17;
      const owned = isOwned(s, e.item.id);
      c.rect(16, y - 2, 202, 15, '#252e43');
      c.text(e.item.label, 22, y + 1, owned ? '#fff6ff' : MUTED, 9);
      c.textRight(owned ? `보유  ${pct(e.rate)}` : pct(e.rate), 213, y + 1, owned ? '#a6e7c1' : GOLD, 9);
    });
    const cy = 62 + specials.length * 17 + 4;
    c.text(`값싼 상점 아이템 ${cheap.length}종`, 22, cy, MUTED, 9);
    c.textRight(pct(cheap.reduce((a, e) => a + e.rate, 0)), 213, cy, GOLD, 9);
    c.text(`(각 ${pct(cheap[0]?.rate ?? 0)}, 중복이면 ${money(GACHA_DUP_REFUND)} 환급)`, 22, cy + 12, MUTED, 7);

    // ---- 결과 ----
    c.rect(230, 38, 238, 200, '#20273b');
    if (this.rolling) this.drawRolling(time);
    else if (this.result) this.drawResult(this.result);
    else {
      c.textCenter('한 번에 하나씩 뽑습니다', 100, '#f7eeff', 11, 349);
      c.textCenter(`1회 ${money(GACHA_COST)} (개인 돈)`, 122, GOLD, 11, 349);
      c.textCenter('뽑은 코스튬은 옷장 [뽑기] 탭에서', 150, MUTED, 9, 349);
      c.textCenter('입고 벗을 수 있습니다', 162, MUTED, 9, 349);
    }

    if (this.msg) c.text(this.msg, 12, 242, GOLD, 9);
    c.rect(12, 251, 456, 1, '#343d56');
    c.text(`Space 뽑기 (${money(GACHA_COST)})     E 바로 입기     Esc Store`, 12, 256, '#c3cce0', 9);
    c.refresh();
  }

  private drawRolling(time: number): void {
    const c = this.scr;
    const dots = '.'.repeat(1 + (Math.floor(time / 120) % 3));
    const flash = Math.floor(time / 90) % 2 === 0;
    c.rect(300, 70, 98, 110, flash ? '#3a3260' : '#2b3250');
    c.textCenter('?', 115, flash ? GOLD : LILAC, 14, 349);
    c.textCenter(`뽑는 중${dots}`, 196, '#f7eeff', 11, 349);
  }

  private drawResult(r: GachaResult): void {
    const c = this.scr;
    const s = gameState;
    if (r.special) c.rect(230, 38, 238, 2, GOLD);
    c.textCenter(r.special ? '특별 코스튬!' : '상점 아이템', 44, r.special ? GOLD : MUTED, 11, 349);
    c.rect(305, 60, 88, 90, r.special ? '#3a3260' : '#293249');
    c.paint((ctx) => {
      const scale = 2;
      const look = lookWithOutfit(playerLook(s.gender, s.baseHair), outfitItems(tryOnItem(s.equipped, r.item)), s.costumeOwnHair);
      drawCharFrame(ctx, look, 'down', 0, 349 - CHAR_W * scale / 2, 72, scale);
    });
    c.textCenter(r.item.label, 156, '#f7eeff', 11, 349);
    c.textCenter(r.duplicate ? `이미 보유 - ${money(r.refund)} 환급` : 'NEW! 옷장에 추가됨', 172, r.duplicate ? MUTED : '#a6e7c1', 9, 349);
    (Object.entries(r.item.effects) as [EffectKind, number][]).forEach(([k, v], i) => {
      const bonus = MINUTE_EFFECTS.includes(k) ? `+${v}분` : `+${Math.round(v * 100)}%`;
      c.textCenter(`${EFFECT_KO[k]} ${bonus}`, 188 + i * 11, '#a6e7c1', 9, 349);
    });
    c.textRight(`${this.pulls}회째`, 462, 226, MUTED, 7);
  }
}
