import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../config/constants';
import { drawLabel, labelWidth, type FontSize } from '../core/Font';
import { drawText, textWidth } from '../core/PixelFont';

/** 메뉴/정산 같은 전체 화면 UI를 한 장의 캔버스에 그린다 (본문은 갈무리 폰트). */
export class ScreenCanvas {
  readonly image: Phaser.GameObjects.Image;
  private tex: Phaser.Textures.CanvasTexture;
  private ctx: CanvasRenderingContext2D;

  constructor(scene: Phaser.Scene, key: string, readonly w = GAME_WIDTH, readonly h = GAME_HEIGHT, x = 0, y = 0) {
    if (scene.textures.exists(key)) scene.textures.remove(key);
    this.tex = scene.textures.createCanvas(key, w, h) as Phaser.Textures.CanvasTexture;
    this.ctx = this.tex.getContext();
    this.image = scene.add.image(x, y, key).setOrigin(0);
  }

  clear(color?: string): this {
    this.ctx.clearRect(0, 0, this.w, this.h);
    if (color) this.rect(0, 0, this.w, this.h, color);
    return this;
  }
  rect(x: number, y: number, w: number, h: number, color: string): this {
    this.ctx.fillStyle = color;
    this.ctx.fillRect(x, y, w, h);
    return this;
  }
  text(s: string, x: number, y: number, color = '#ffffff', size: FontSize = 11): this {
    drawLabel(this.ctx, s, x, y, color, size);
    return this;
  }
  textRight(s: string, xRight: number, y: number, color = '#ffffff', size: FontSize = 11): this {
    return this.text(s, xRight - labelWidth(s, size), y, color, size);
  }
  /** @param cx 가운데 기준 x (기본: 화면 가운데) */
  textCenter(s: string, y: number, color = '#ffffff', size: FontSize = 11, cx = this.w / 2): this {
    return this.text(s, cx - labelWidth(s, size) / 2, y, color, size);
  }
  /** 큰 글자(등급 S/A/B/C/D)는 3x5 비트맵 폰트를 확대해서 그린다 */
  big(letter: string, cx: number, y: number, color: string, scale = 8): this {
    drawText(this.ctx, letter, Math.floor(cx - textWidth(letter, scale) / 2), y, color, scale);
    return this;
  }
  refresh(): this { this.tex.refresh(); return this; }
}
