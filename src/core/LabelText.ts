import Phaser from 'phaser';
import { drawText, textWidth, GLYPH_H } from './PixelFont';

/** 비트맵 폰트로 그린 동적 텍스트 이미지 (스케일에 흐려지지 않음). */
export class LabelText {
  private tex: Phaser.Textures.CanvasTexture;
  readonly image: Phaser.GameObjects.Image;
  private last = '';

  constructor(scene: Phaser.Scene, key: string, private maxChars: number, x: number, y: number, private color = '#ffffff', readonly scale = 2) {
    const w = maxChars * 4;
    const h = GLYPH_H + 2;
    this.tex = scene.textures.createCanvas(key, w, h) as Phaser.Textures.CanvasTexture;
    this.image = scene.add.image(x, y, key).setOrigin(0).setScrollFactor(0).setScale(scale);
  }

  /** 화면에서 차지하는 높이(px) */
  get height(): number { return (GLYPH_H + 2) * this.scale; }

  set(text: string): void {
    if (text === this.last) return;
    this.last = text;
    const ctx = this.tex.getContext();
    ctx.clearRect(0, 0, this.maxChars * 4, GLYPH_H + 2);
    const t = text.slice(0, this.maxChars);
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(0, 0, textWidth(t) + 2, GLYPH_H + 2);
    drawText(ctx, t, 1, 1, this.color);
    this.tex.refresh();
  }
}
