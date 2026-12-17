import Phaser from 'phaser';
import { drawHudPlate, type FramePalette } from '../ui/TitleArt';
import { drawLabel, labelWidth } from './Font';

const H = 16;
const PAD = 3;

/** 갈무리 폰트로 그린 HUD/토스트용 한 줄 텍스트 이미지 (배경 반투명). */
export class LabelText {
  private tex: Phaser.Textures.CanvasTexture;
  readonly image: Phaser.GameObjects.Image;
  private last = '';

  /**
   * @param maxWidth 캔버스 폭(px) — 이보다 긴 문장은 잘린다
   * @param rightAlign true면 x를 오른쪽 끝 기준으로 삼는다
   */
  constructor(scene: Phaser.Scene, key: string, private maxWidth: number, private x: number, y: number,
    private color = '#ffffff', private rightAlign = false, private plate?: FramePalette) {
    if (scene.textures.exists(key)) scene.textures.remove(key);
    this.tex = scene.textures.createCanvas(key, maxWidth, H) as Phaser.Textures.CanvasTexture;
    this.image = scene.add.image(x, y, key).setOrigin(0).setScrollFactor(0);
  }

  /** 화면에서 차지하는 높이(px) */
  get height(): number { return H; }

  setY(y: number): this { this.image.setY(y); return this; }

  set(text: string): void {
    if (text === this.last) return;
    this.last = text;
    const ctx = this.tex.getContext();
    ctx.clearRect(0, 0, this.maxWidth, H);
    if (text) {
      const w = Math.min(this.maxWidth, labelWidth(text, 11) + PAD * 2);
      if (this.plate) drawHudPlate(ctx, w, H, this.plate);
      else { ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(0, 0, w, H); }
      drawLabel(ctx, text, PAD, 1, this.color, 11);
      if (this.rightAlign) this.image.setX(this.x - w);
    }
    this.tex.refresh();
  }
}
