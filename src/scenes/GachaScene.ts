import Phaser from 'phaser';
import { CHAR_W, GAME_WIDTH } from '../config/constants';
import { GACHA_COST, GACHA_DUP_REFUND, GACHA_RARE_RATE } from '../config/gacha';
import { EFFECT_KO, MINUTE_EFFECTS, type EffectKind, type Item } from '../config/items';
import { gameState, type GameState } from '../core/GameState';
import { InputManager } from '../core/InputManager';
import { drawCharFrame, lookWithOutfit, playerLook } from '../core/PixelArt';
import { money } from '../core/format';
import { gachaBlockedReason, gachaPool, pullGacha, type GachaResult } from '../systems/GachaSystem';
import { equipItem, isEquipped, isOwned, outfitItems, tryOnItem } from '../systems/WardrobeSystem';
import { GACHA_ROLL_MS, GACHA_SKIP_AFTER_MS, drawGachaPull, drawRevealFx, type GachaTier } from '../ui/GachaAnim';
import { ScreenCanvas } from '../ui/ScreenCanvas';
import { setTouchKeys } from '../ui/TouchControls';

const GOLD = '#f6cd8c';
const LILAC = '#d8bbff';
const PINK = '#ff9cc8';
const MUTED = '#a0aac2';
const RARE_SHINE = ['#ffd56b', '#ffb0d8', '#d8bbff', '#9fe6ff', '#ffb0d8'];
const NAV_MS = 100;
const SHOWCASE_MS = 1800; // 광고처럼 혼자 코스튬을 돌려 보여 주는 간격 (방향키를 누르면 멈춘다)
const FRAME_MS = 120; // 반짝임 다시 그리기 간격

const pct = (rate: number): string => `${Math.round(rate * 1000) / 10}%`;
const effectText = (k: EffectKind, v: number): string => `${EFFECT_KO[k]} ${MINUTE_EFFECTS.includes(k) ? `+${v}분` : `+${Math.round(v * 100)}%`}`;

/** 캐릭터 한 명을 2배로 (상자 가운데 정렬) */
function drawFigure(ctx: CanvasRenderingContext2D, s: GameState, outfit: GameState['equipped'], cx: number, y: number): void {
  const scale = 2;
  const look = lookWithOutfit(playerLook(s.gender, s.baseHair), outfitItems(outfit), s.costumeOwnHair);
  drawCharFrame(ctx, look, 'down', 0, cx - CHAR_W * scale / 2, y, scale);
}

/** 코스튬 뽑기: 개인 돈으로 한 번에 하나씩 뽑는다. 목록에서 고른 코스튬을 미리 입어 볼 수 있다. */
export class GachaScene extends Phaser.Scene {
  private controls!: InputManager;
  private scr!: ScreenCanvas;
  private result: GachaResult | null = null;
  private startAt = 0; // 뽑기 연출 시작 시각
  private revealAt = 0; // 이 시각까지는 뽑는 중 연출 (이후 결과 공개)
  private tier: GachaTier = 'normal';
  private rolling = false;
  private msg = '';
  private pulls = 0;
  private row = 0;
  private showcase = true; // 광고 모드: 아무 키도 안 누르면 코스튬을 차례로 보여 준다
  private lastShow = 0;
  private lastNav = -Infinity;
  private lastFrame = 0;

  constructor() { super('Gacha'); }

  private get specials(): Item[] { return gachaPool().filter((e) => e.special).map((e) => e.item); }

  create(): void {
    setTouchKeys([{ label: 'E 바로 입기', key: 'E' }, { label: 'H 머리', key: 'H' }]); // 모바일: 키보드 전용 키를 버튼으로
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => setTouchKeys([]));
    this.result = null;
    this.rolling = false;
    this.msg = '';
    this.pulls = 0;
    this.row = 0;
    this.showcase = true;
    this.lastShow = 0;
    this.lastNav = -Infinity;
    this.controls = new InputManager(this);
    this.scr = new ScreenCanvas(this, 'scr_gacha');
    this.draw(0);
    (window as unknown as { __fixOutGacha?: unknown }).__fixOutGacha = this;
  }

  update(time: number): void {
    if (this.rolling) {
      if (this.controls.consumeAction() && time - this.startAt >= GACHA_SKIP_AFTER_MS) this.revealAt = time; // Space: 연출 건너뛰기
      if (time >= this.revealAt) { this.rolling = false; this.revealAt = time; this.controls.reset(); }
      this.draw(time);
      return;
    }
    if (this.controls.consumePause()) {
      this.scene.start('Store');
      return;
    }
    let redraw = time - this.lastFrame >= (this.result && time - this.revealAt < 2400 ? 30 : FRAME_MS);
    const count = this.specials.length;
    const dir = time - this.lastNav >= NAV_MS ? this.controls.pollMove(time) : null;
    if (dir === 'up' || dir === 'down') {
      this.lastNav = time;
      this.showcase = false;
      this.result = null; // 목록을 움직이면 결과 대신 미리보기로
      this.msg = '';
      this.row = (this.row + (dir === 'down' ? 1 : count - 1)) % count;
      redraw = true;
    } else if (this.showcase && !this.result && time - this.lastShow >= SHOWCASE_MS) {
      this.lastShow = time;
      this.row = (this.row + 1) % count;
      redraw = true;
    }
    if (this.controls.consumeAction()) { this.pull(time); redraw = true; }
    const key = this.controls.consumeKey();
    if (key === 'E' && this.result) { this.wear(); redraw = true; }
    if (key === 'H') {
      gameState.costumeOwnHair = !gameState.costumeOwnHair;
      this.msg = `뽑기 코스튬 머리: ${gameState.costumeOwnHair ? '내 머리' : '코스튬 전용 머리'}`;
      redraw = true;
    }
    if (redraw) this.draw(time);
  }

  private pull(time: number): void {
    const why = gachaBlockedReason(gameState);
    if (why) { this.msg = why; return; }
    this.result = pullGacha(gameState);
    this.pulls += 1;
    this.msg = '';
    const r = this.result;
    this.tier = !r.special ? 'normal' : r.item.id in GACHA_RARE_RATE ? 'rare' : 'special';
    this.rolling = true;
    this.startAt = time;
    this.revealAt = time + GACHA_ROLL_MS[this.tier];
  }

  private wear(): void {
    const it = this.result!.item;
    if (isEquipped(gameState, it.id)) { this.msg = '이미 착용 중입니다'; return; }
    equipItem(gameState, it.id);
    this.msg = `${it.label} 착용`;
  }

  private draw(time: number): void {
    this.lastFrame = time;
    const s = gameState;
    const c = this.scr.clear('#171c2d');
    c.text('Store / 코스튬 뽑기', 12, 8, GOLD, 14);
    c.textRight(`내 돈 ${money(s.money)}`, GAME_WIDTH - 12, 10, '#a6e7c1');
    c.rect(12, 30, GAME_WIDTH - 24, 1, '#343d56');

    // ---- 확률표 (고르면 오른쪽에서 미리 입어 본다) ----
    const pool = gachaPool();
    const specials = pool.filter((e) => e.special);
    const cheap = pool.filter((e) => !e.special);
    c.rect(12, 38, 210, 200, '#20273b');
    c.text('확률 안내', 19, 43, LILAC, 11);
    const shine = RARE_SHINE[Math.floor(time / FRAME_MS) % RARE_SHINE.length];
    specials.forEach((e, i) => {
      const y = 62 + i * 17;
      const owned = isOwned(s, e.item.id);
      const selected = i === this.row && !this.result;
      if (e.rare) { // 희귀: 금테 두른 보라 줄 + 반짝이는 이름
        c.rect(16, y - 2, 202, 15, shine).rect(17, y - 1, 200, 13, selected ? '#6a3a8a' : '#4a2a6a');
        if (selected) c.rect(17, y - 1, 2, 13, '#fff6c2');
        c.rect(21, y, 19, 9, shine);
        c.text('희귀', 22, y + 1, '#3a2350', 7);
        c.text(e.item.label, 44, y + 1, shine, 9);
        c.textRight(owned ? `보유  ${pct(e.rate)}` : pct(e.rate), 213, y + 1, owned ? '#a6e7c1' : '#fff6c2', 9);
        return;
      }
      c.rect(16, y - 2, 202, 15, selected ? '#383751' : '#252e43');
      if (selected) c.rect(16, y - 2, 2, 15, LILAC);
      c.text(e.item.label, 22, y + 1, selected || owned ? '#fff6ff' : MUTED, 9);
      c.textRight(owned ? `보유  ${pct(e.rate)}` : pct(e.rate), 213, y + 1, owned ? '#a6e7c1' : GOLD, 9);
    });
    const cy = 62 + specials.length * 17 + 4;
    c.text(`값싼 상점 아이템 ${cheap.length}종`, 22, cy, MUTED, 9);
    c.textRight(pct(cheap.reduce((a, e) => a + e.rate, 0)), 213, cy, GOLD, 9);
    c.text(`(각 ${pct(cheap[0]?.rate ?? 0)}, 중복이면 ${money(GACHA_DUP_REFUND)} 환급)`, 22, cy + 12, MUTED, 7);

    // ---- 오른쪽: 광고 + 미리 입어보기 / 뽑는 중 / 결과 ----
    c.rect(230, 38, 238, 200, '#20273b');
    if (this.rolling) drawGachaPull(c, time - this.startAt, this.tier, time);
    else if (this.result) this.drawResult(this.result, time);
    else this.drawPreview(time, specials[this.row].item);

    if (this.msg) c.text(this.msg, 12, 242, GOLD, 9);
    c.rect(12, 251, 456, 1, '#343d56');
    c.text(`상하 미리보기   Space 뽑기 (${money(GACHA_COST)})   E 바로 입기   H 머리   Esc Store`, 12, 256, '#c3cce0', 9);
    c.refresh();
  }

  /** 광고 배너: 테두리 색이 돌아가며 반짝이고, 별이 깜빡인다 */
  private drawBanner(time: number): void {
    const c = this.scr;
    const tick = Math.floor(time / FRAME_MS);
    const colors = [GOLD, PINK, LILAC, '#9fe6ff'];
    c.rect(234, 42, 230, 30, colors[tick % colors.length]);
    c.rect(236, 44, 226, 26, '#3a2350');
    for (let i = 0; i < 6; i++) { // 줄무늬 조명
      const lit = (i + tick) % 3 === 0;
      c.rect(238 + i * 38, 45, 2, 2, lit ? '#fff6c2' : '#6a4a80');
    }
    const sparkle = tick % 2 === 0;
    c.text('*', 244, 51, sparkle ? '#fff6c2' : PINK, 14);
    c.text('*', 452, 51, sparkle ? PINK : '#fff6c2', 14);
    c.textCenter('한정 코스튬 뽑기!', 48, '#fff6dc', 14, 349);
    const specials = gachaPool().filter((e) => e.special);
    c.textCenter(`특별 코스튬 ${specials.length}종 확률 ${pct(specials.reduce((a, e) => a + e.rate, 0))}  /  희귀 ${specials.filter((e) => e.rare).length}종 등장!`, 63, sparkle ? GOLD : '#ffe7b0', 7, 349);
  }

  private drawPreview(time: number, it: Item): void {
    const c = this.scr;
    const s = gameState;
    this.drawBanner(time);
    c.rect(238, 78, 104, 96, '#293249');
    c.rect(356, 78, 104, 96, '#352d4a');
    c.textCenter('현재 착용', 82, MUTED, 9, 290);
    c.textCenter(this.showcase ? '코스튬 소개' : '미리 입어보기', 82, LILAC, 9, 408);
    c.paint((ctx) => {
      drawFigure(ctx, s, s.equipped, 290, 96);
      drawFigure(ctx, s, tryOnItem(s.equipped, it), 408, 96);
    });
    c.textCenter(it.label, 180, '#f7eeff', 11, 349);
    (Object.entries(it.effects) as [EffectKind, number][]).forEach(([k, v], i) => {
      c.textCenter(effectText(k, v), 194 + i * 11, '#a6e7c1', 9, 349);
    });
    const blink = Math.floor(time / 400) % 2 === 0;
    c.textCenter(isOwned(s, it.id) ? '보유 중  /  Space로 다른 코스튬 뽑기' : 'Space로 뽑아 보세요!', 222, blink ? GOLD : '#ffe7b0', 9, 349);
  }

  private drawResult(r: GachaResult, time: number): void {
    const c = this.scr;
    const s = gameState;
    if (r.special) c.rect(230, 38, 238, 2, GOLD);
    c.textCenter(r.special ? '특별 코스튬!' : '상점 아이템', 44, r.special ? GOLD : MUTED, 11, 349);
    c.rect(305, 60, 88, 90, r.special ? '#3a3260' : '#293249');
    c.paint((ctx) => drawFigure(ctx, s, tryOnItem(s.equipped, r.item), 349, 72));
    c.textCenter(r.item.label, 156, '#f7eeff', 11, 349);
    c.textCenter(r.duplicate ? `이미 보유 - ${money(r.refund)} 환급` : 'NEW! 옷장에 추가됨', 172, r.duplicate ? MUTED : '#a6e7c1', 9, 349);
    (Object.entries(r.item.effects) as [EffectKind, number][]).forEach(([k, v], i) => {
      c.textCenter(effectText(k, v), 188 + i * 11, '#a6e7c1', 9, 349);
    });
    c.textRight(`${this.pulls}회째  /  상하: 미리보기로`, 462, 226, MUTED, 7);
    drawRevealFx(c, time - this.revealAt, r.special, r.item.id in GACHA_RARE_RATE, time);
  }
}
