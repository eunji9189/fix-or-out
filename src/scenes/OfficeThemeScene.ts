import Phaser from 'phaser';
import { OFFICE_ART, OFFICE_FACILITY_FRAMES } from '../config/assets';
import { GAME_WIDTH } from '../config/constants';
import { OFFICE_CELL_SIZE, OFFICE_MAP } from '../config/maps/office';
import { OFFICE_THEMES, type OfficeThemeId } from '../config/officeThemes';
import { gameState, isDevRun } from '../core/GameState';
import { InputManager } from '../core/InputManager';
import { money } from '../core/format';
import { parseMap } from '../systems/Grid';
import { buyAndSelectOfficeTheme, ownsOfficeTheme } from '../systems/OfficeThemeSystem';
import { saveGame } from '../systems/SaveSystem';
import { ScreenCanvas } from '../ui/ScreenCanvas';

const previewMap = parseMap(OFFICE_MAP);

export class OfficeThemeScene extends Phaser.Scene {
  private controls!: InputManager;
  private screen!: ScreenCanvas;
  private row = 0;
  private message = '';
  private lastNav = 0;

  constructor() { super('OfficeThemes'); }

  create(): void {
    this.row = OFFICE_THEMES.findIndex(({ id }) => id === gameState.officeTheme);
    this.message = '';
    this.lastNav = -Infinity;
    this.controls = new InputManager(this);
    this.screen = new ScreenCanvas(this, 'scr_office_themes');
    OFFICE_THEMES.forEach((_, index) => {
      this.add.zone(8, 40 + index * 38, 172, 32).setOrigin(0)
        .setInteractive({ useHandCursor: true }).on('pointerdown', () => this.select(index));
    });
    this.add.zone(192, 215, 104, 22).setOrigin(0)
      .setInteractive({ useHandCursor: true }).on('pointerdown', () => this.applySelection());
    this.add.zone(389, 215, 83, 22).setOrigin(0)
      .setInteractive({ useHandCursor: true }).on('pointerdown', () => this.scene.start('Store'));
    this.draw();
  }

  update(time: number): void {
    const direction = this.controls.pollMove(time);
    if ((direction === 'up' || direction === 'down') && time - this.lastNav >= 100) {
      this.lastNav = time;
      this.select((this.row + (direction === 'down' ? 1 : OFFICE_THEMES.length - 1)) % OFFICE_THEMES.length);
    }
    if (this.controls.consumePause()) {
      this.scene.start('Store');
      return;
    }
    if (this.controls.consumeAction()) this.applySelection();
  }

  private select(index: number): void {
    this.row = index;
    this.message = '';
    this.draw();
  }

  private applySelection(): void {
    const selected = OFFICE_THEMES[this.row];
    if (buyAndSelectOfficeTheme(gameState, selected.id)) {
      if (!isDevRun()) saveGame(gameState);
      this.message = `${selected.label} 적용 완료`;
    } else {
      this.message = '개인 돈이 부족합니다';
    }
    this.draw();
  }

  private draw(): void {
    const screen = this.screen.clear('#1b2638');
    const selected = OFFICE_THEMES[this.row];
    screen.text('Store / 맵 테마', 8, 7, '#facc15', 14);
    screen.textRight(`내 돈 ${money(gameState.money)}`, GAME_WIDTH - 8, 10, '#86efac');
    screen.rect(8, 28, GAME_WIDTH - 16, 1, '#475569');
    OFFICE_THEMES.forEach(({ id, label, price }, i) => {
      const y = 40 + i * 38;
      const current = id === gameState.officeTheme;
      const owned = ownsOfficeTheme(gameState, id);
      screen.rect(8, y, 172, 32, i === this.row ? '#354962' : '#233348');
      screen.text(`${i === this.row ? '> ' : '  '}${label}`, 12, y + 5);
      screen.text(current ? '적용 중' : price === 0 ? '무료' : owned ? '보유' : money(price), 25, y + 18,
        current ? '#86efac' : '#cbd5e1', 9);
    });
    this.drawPreview(selected.id);
    screen.text(selected.detail, 192, 199, '#cbd5e1', 9);
    screen.rect(192, 215, 104, 22, '#3a526c');
    screen.text(ownsOfficeTheme(gameState, selected.id) ? '적용' : '구매 후 적용', 201, 221, '#ffffff', 9);
    screen.rect(389, 215, 83, 22, '#334155');
    screen.text('Store로', 399, 221, '#ffffff', 9);
    if (this.message) screen.text(this.message, 192, 248, '#facc15', 9);
    screen.text('Space: 구매 / 적용     Esc: Store', 8, 248, '#94a3b8', 9);
    screen.refresh();
  }

  private drawPreview(id: OfficeThemeId): void {
    const x = 192, y = 40, width = 280;
    const tile = width / previewMap.w;
    const facilities = OFFICE_ART.facilities;
    const source = this.textures.get(facilities.key).getSourceImage() as HTMLImageElement;
    const background = this.textures.get(OFFICE_ART.backgrounds[id].key).getSourceImage() as HTMLImageElement;
    this.screen.paint((ctx) => {
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(background, x, y, width, Math.round(tile * previewMap.h));
      let car = 0;
      previewMap.tiles.forEach((row, ty) => row.forEach((kind, tx) => {
        const index = kind === 'car' ? OFFICE_ART.cars[car++] : OFFICE_FACILITY_FRAMES[kind]?.open;
        if (index === undefined) return;
        const size = facilities.size * facilities.scale * tile / OFFICE_CELL_SIZE;
        ctx.drawImage(source, index * facilities.size, 0, facilities.size, facilities.size,
          x + Math.round(tx * tile), y + Math.round(ty * tile), Math.round(size), Math.round(size));
      }));
      ctx.restore();
    });
  }
}
