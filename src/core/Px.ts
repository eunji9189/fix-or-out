/** 도트 버퍼와 색 도구. PixelArt / CostumeArt가 함께 쓴다. */
export class Px {
  readonly d: (string | null)[];
  constructor(readonly w: number, readonly h: number) { this.d = new Array(w * h).fill(null); }
  set(x: number, y: number, c: string | null): this { if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y * this.w + x] = c; return this; }
  get(x: number, y: number): string | null { return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.d[y * this.w + x] : null; }
  rect(x: number, y: number, w: number, h: number, c: string | null): this {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c);
    return this;
  }
  /** 모서리를 r픽셀만큼 깎은 사각형 */
  rrect(x: number, y: number, w: number, h: number, c: string, r = 1): this {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      if (Math.min(i, w - 1 - i) + Math.min(j, h - 1 - j) < r) continue;
      this.set(x + i, y + j, c);
    }
    return this;
  }
  mirror(): Px {
    const o = new Px(this.w, this.h);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) o.set(this.w - 1 - x, y, this.get(x, y));
    return o;
  }
  /** 빈 칸 중 상하좌우에 칠해진 칸이 있으면 그 색을 진하게 해서 외곽선으로 칠한다 */
  outline(fn: (neighbor: string) => string): this {
    const add: [number, number, string][] = [];
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (this.get(x, y)) continue;
      const n = [this.get(x - 1, y), this.get(x + 1, y), this.get(x, y - 1), this.get(x, y + 1)].find(Boolean);
      if (n) add.push([x, y, fn(n)]);
    }
    for (const [x, y, c] of add) this.set(x, y, c);
    return this;
  }
  draw(ctx: CanvasRenderingContext2D, ox: number, oy: number, s = 1): void {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const c = this.get(x, y);
      if (!c) continue;
      ctx.fillStyle = c;
      ctx.fillRect(ox + x * s, oy + y * s, s, s);
    }
  }
}

/** k<0 어둡게, k>0 밝게 (-1~1) */
export function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number): number => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)));
  return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map(f).map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}
