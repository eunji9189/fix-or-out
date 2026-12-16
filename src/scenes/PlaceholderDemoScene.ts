import Phaser from 'phaser';
import {
  FACINGS, ICON_NAMES, ICONS, SPRITES, TILESETS, charFrame, iconIndex, tileIndex, type TileName,
} from '../config/assets';
import { CHAR_H, CHAR_W, GAME_HEIGHT, GAME_WIDTH, ICON_SIZE, TILE_SIZE } from '../config/constants';

/** M0 확인용 씬: 480x270 해상도, 정수배 확대, 플레이스홀더 타일/캐릭터/아이콘 표시. */
export class PlaceholderDemoScene extends Phaser.Scene {
  constructor() { super('PlaceholderDemo'); }

  create(): void {
    const cols = GAME_WIDTH / TILE_SIZE; // 30
    const rows = Math.ceil(GAME_HEIGHT / TILE_SIZE); // 17
    const key = TILESETS.office.key;

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const wall = y === 0 || x === 0 || x === cols - 1 || y === rows - 1;
        this.add.image(x * TILE_SIZE, y * TILE_SIZE, key, tileIndex(wall ? 'wall' : 'floor')).setOrigin(0);
      }
    }

    const put = (name: TileName, x: number, y: number): void => {
      this.add.image(x * TILE_SIZE, y * TILE_SIZE, key, tileIndex(name)).setOrigin(0);
    };
    put('inbox', 2, 2); put('inbox', 3, 2);
    put('pc', 8, 2); put('pc', 10, 2); put('pc', 12, 2);
    put('build', 16, 2);
    put('coffee', 20, 2);
    put('boss_desk', 25, 2);
    put('sub_desk', 25, 5);
    put('car', 8, 10); put('car', 11, 10);
    put('door', 29 - 1, 8); put('door', 14, 0);

    // 캐릭터: 4방향 x (정지 프레임) 한 줄씩
    const sprites = [SPRITES.playerM, SPRITES.playerF, SPRITES.boss, SPRITES.sub];
    sprites.forEach((s, i) => {
      FACINGS.forEach((f, j) => {
        this.add.image(48 + i * 80 + j * 18, 140, s.key, charFrame(f, 0)).setOrigin(0);
      });
      // 걷기 프레임 3개 (아래 방향)
      for (let n = 0; n < 3; n++) {
        this.add.image(48 + i * 80 + n * 18, 180, s.key, charFrame('down', n)).setOrigin(0);
      }
    });
    void CHAR_W; void CHAR_H;

    // 업무 아이콘 8x8 전체
    ICON_NAMES.forEach((n, i) => {
      this.add.image(48 + i * 12, 224, ICONS.key, iconIndex(n)).setOrigin(0);
    });
    void ICON_SIZE;

    this.cameras.main.setBackgroundColor('#14121c');
  }
}
