import Phaser from 'phaser';
import { CHAR_W, GAME_WIDTH } from '../config/constants';
import { GACHA_SPECIAL_IDS } from '../config/gacha';
import { itemById } from '../config/items';
import { gameState } from '../core/GameState';
import { InputManager } from '../core/InputManager';
import { drawCharFrame, lookWithOutfit, playerLook } from '../core/PixelArt';
import { money } from '../core/format';
import { outfitItems, tryOnItem } from '../systems/WardrobeSystem';
import { ScreenCanvas } from '../ui/ScreenCanvas';

const CATEGORIES = [
  { label: '코스튬', detail: '헤어, 의상, 액세서리', scene: 'Wardrobe' },
  { label: '코스튬 뽑기', detail: '뽑기 전용 세트 7종', scene: 'Gacha' },
  { label: '맵 테마', detail: '사무실과 차고지 꾸미기', scene: 'OfficeThemes' },
] as const;
const CARD_W = 136;
const CARD_STEP = 144;
const AD_SWAP_MS = 1400; // 뽑기 카드 광고: 코스튬이 바뀌는 간격
const AD_FRAME_MS = 200;

export class StoreScene extends Phaser.Scene {
  private controls!: InputManager;
  private screen!: ScreenCanvas;
  private selected = 0;
  private lastNav = 0;
  private lastFrame = 0;

  constructor() { super('Store'); }

  create(): void {
    this.selected = 0;
    this.lastNav = -Infinity;
    this.controls = new InputManager(this);
    this.screen = new ScreenCanvas(this, 'scr_store');
    CATEGORIES.forEach(({ scene }, index) => {
      this.add.zone(30 + index * CARD_STEP, 76, CARD_W, 112).setOrigin(0)
        .setInteractive({ useHandCursor: true }).on('pointerdown', () => this.scene.start(scene));
    });
    this.add.zone(30, 213, 100, 24).setOrigin(0)
      .setInteractive({ useHandCursor: true }).on('pointerdown', () => this.scene.start('Prep'));
    this.draw();
  }

  update(time: number): void {
    if (this.controls.consumePause()) {
      this.scene.start('Prep');
      return;
    }
    if (time - this.lastFrame >= AD_FRAME_MS) { this.lastFrame = time; this.draw(time); }
    const direction = this.controls.pollMove(time);
    if (direction && time - this.lastNav >= 120) {
      this.lastNav = time;
      const step = direction === 'left' || direction === 'up' ? -1 : 1;
      this.selected = Math.max(0, Math.min(CATEGORIES.length - 1, this.selected + step));
      this.draw(time);
    }
    if (this.controls.consumeAction()) this.scene.start(CATEGORIES[this.selected].scene);
  }

  private draw(time = 0): void {
    const screen = this.screen.clear('#192637');
    screen.text('Store', 12, 9, '#facc15', 14);
    screen.textRight(`내 돈 ${money(gameState.money)}`, GAME_WIDTH - 12, 10, '#86efac');
    screen.rect(12, 32, GAME_WIDTH - 24, 1, '#475569');
    CATEGORIES.forEach(({ label, detail }, index) => {
      const x = 30 + index * CARD_STEP;
      const active = index === this.selected;
      screen.rect(x, 76, CARD_W, 112, active ? '#364c61' : '#283b4d');
      if (active) screen.rect(x, 76, CARD_W, 2, '#facc15');
      if (CATEGORIES[index].scene === 'Gacha') { this.drawGachaAd(x, active, time); return; }
      screen.textCenter(label, 112, '#fff5dc', 14, x + CARD_W / 2);
      screen.textCenter(detail, 139, '#cbd5e1', 9, x + CARD_W / 2);
    });
    screen.rect(30, 213, 100, 24, '#334155');
    screen.text('출근 준비', 43, 220);
    screen.text('좌/우: 선택     Space: 열기     Esc: 돌아가기', 30, 250, '#94a3b8', 9);
    screen.refresh();
  }

  /** 뽑기 카드는 광고처럼: 반짝이는 테두리와 NEW 배지, 코스튬을 돌려 입은 내 캐릭터 */
  private drawGachaAd(x: number, active: boolean, time: number): void {
    const screen = this.screen;
    const s = gameState;
    const tick = Math.floor(time / AD_FRAME_MS);
    const glow = ['#facc15', '#ff9cc8', '#d8bbff', '#9fe6ff'][tick % 4];
    screen.rect(x, 76, CARD_W, 2, glow).rect(x, 186, CARD_W, 2, glow).rect(x, 76, 2, 112, glow).rect(x + CARD_W - 2, 76, 2, 112, glow);
    screen.rect(x + CARD_W - 34, 79, 28, 11, tick % 2 ? '#ff5f8f' : '#facc15');
    screen.textCenter('NEW', 80, tick % 2 ? '#fff5dc' : '#3a2350', 9, x + CARD_W - 20);
    screen.text(tick % 2 ? '*' : '+', x + 7, 80, '#fff6c2', 11);
    screen.textCenter('코스튬 뽑기', 95, '#fff5dc', 14, x + CARD_W / 2);
    const id = GACHA_SPECIAL_IDS[Math.floor(time / AD_SWAP_MS) % GACHA_SPECIAL_IDS.length];
    const item = itemById(id);
    screen.paint((ctx) => {
      const scale = 2;
      const look = lookWithOutfit(playerLook(s.gender, s.baseHair), outfitItems(tryOnItem(s.equipped, item)), s.costumeOwnHair);
      drawCharFrame(ctx, look, 'down', 0, x + CARD_W / 2 - CHAR_W * scale / 2, 108, scale);
    });
    screen.textCenter(item.label, 176, active ? '#facc15' : '#fff5dc', 9, x + CARD_W / 2);
  }
}
