import Phaser from 'phaser';
import { GAME_WIDTH } from '../config/constants';
import { gameState } from '../core/GameState';
import { InputManager } from '../core/InputManager';
import { money } from '../core/format';
import { ScreenCanvas } from '../ui/ScreenCanvas';

const CATEGORIES = [
  { label: '코스튬', detail: '헤어, 의상, 액세서리', scene: 'Wardrobe' },
  { label: '코스튬 뽑기', detail: '뽑기 전용 세트 7종', scene: 'Gacha' },
  { label: '맵 테마', detail: '사무실과 차고지 꾸미기', scene: 'OfficeThemes' },
] as const;
const CARD_W = 136;
const CARD_STEP = 144;

export class StoreScene extends Phaser.Scene {
  private controls!: InputManager;
  private screen!: ScreenCanvas;
  private selected = 0;
  private lastNav = 0;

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
    const direction = this.controls.pollMove(time);
    if (direction && time - this.lastNav >= 120) {
      this.lastNav = time;
      const step = direction === 'left' || direction === 'up' ? -1 : 1;
      this.selected = Math.max(0, Math.min(CATEGORIES.length - 1, this.selected + step));
      this.draw();
    }
    if (this.controls.consumeAction()) this.scene.start(CATEGORIES[this.selected].scene);
  }

  private draw(): void {
    const screen = this.screen.clear('#192637');
    screen.text('Store', 12, 9, '#facc15', 14);
    screen.textRight(`내 돈 ${money(gameState.money)}`, GAME_WIDTH - 12, 10, '#86efac');
    screen.rect(12, 32, GAME_WIDTH - 24, 1, '#475569');
    CATEGORIES.forEach(({ label, detail }, index) => {
      const x = 30 + index * CARD_STEP;
      const active = index === this.selected;
      screen.rect(x, 76, CARD_W, 112, active ? '#364c61' : '#283b4d');
      if (active) screen.rect(x, 76, CARD_W, 2, '#facc15');
      screen.textCenter(label, 112, '#fff5dc', 14, x + CARD_W / 2);
      screen.textCenter(detail, 139, '#cbd5e1', 9, x + CARD_W / 2);
    });
    screen.rect(30, 213, 100, 24, '#334155');
    screen.text('출근 준비', 43, 220);
    screen.text('좌/우: 선택     Space: 열기     Esc: 돌아가기', 30, 250, '#94a3b8', 9);
    screen.refresh();
  }
}
