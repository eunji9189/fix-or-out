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
  /** 캔버스에 직접 그리기 (도트 캐릭터 미리보기 등) */
  paint(fn: (ctx: CanvasRenderingContext2D) => void): this {
    fn(this.ctx);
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
  /** 폭(maxW)을 넘으면 공백 단위로(안 되면 글자 단위로) 줄바꿈해서 그린다. 그린 줄 수를 돌려준다. */
  wrap(s: string, x: number, y: number, maxW: number, color = '#ffffff', size: FontSize = 11, lineH = 12): number {
    const lines: string[] = [];
    let cur = '';
    const push = (t: string): void => { lines.push(t); cur = ''; };
    for (const word of s.split(' ')) {
      const next = cur ? `${cur} ${word}` : word;
      if (labelWidth(next, size) <= maxW) { cur = next; continue; }
      if (cur) push(cur);
      cur = '';
      for (const ch of word) { // 단어 하나가 너무 길면 글자 단위로 자른다
        if (labelWidth(cur + ch, size) > maxW && cur) push(cur);
        cur += ch;
      }
    }
    if (cur) lines.push(cur);
    lines.forEach((l, i) => this.text(l, x, y + i * lineH, color, size));
    return lines.length;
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
  /** 방향 화살표(채운 다각형). 발표 리듬 미니게임용 */
  arrow(dir: 'up' | 'down' | 'left' | 'right', cx: number, cy: number, size: number, color: string): this {
    const c = this.ctx;
    const r = size / 2;
    const [dx, dy] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[dir];
    // 로컬 좌표 (앞쪽 f, 옆쪽 s) -> 화면 좌표
    const pts: [number, number][] = [[1, 0], [0.1, 1], [0.1, 0.4], [-1, 0.4], [-1, -0.4], [0.1, -0.4], [0.1, -1]];
    c.fillStyle = color;
    c.beginPath();
    pts.forEach(([f, sd], i) => {
      const x = cx + (dx * f + -dy * sd) * r;
      const y = cy + (dy * f + dx * sd) * r;
      if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
    });
    c.closePath();
    c.fill();
    return this;
  }
  refresh(): this { this.tex.refresh(); return this; }
}
