import subset from 'virtual:galmuri-subset';

/**
 * 갈무리(Galmuri, OFL-1.1) 픽셀 한글 폰트를 BDF 비트맵으로 직접 그린다.
 * 브라우저 폰트 래스터라이저를 쓰지 않아서 어떤 환경에서도 픽셀이 번지지 않는다.
 * 사용하는 글자만 빌드 시점에 추려 담는다 (tools/fontSubsetPlugin.ts).
 */
export type FontSize = 7 | 9 | 11 | 14;

interface Glyph { dw: number; w: number; h: number; xo: number; yo: number; bits: Uint8Array }
interface Face { cap: number; glyphs: Map<number, Glyph> }

const faces = new Map<FontSize, Face>();

function face(size: FontSize): Face {
  let f = faces.get(size);
  if (f) return f;
  const src = subset[size];
  const glyphs = new Map<number, Glyph>();
  for (const [cp, [dw, w, h, xo, yo, hex]] of Object.entries(src.glyphs)) {
    const bpr = Math.ceil(w / 8);
    const bits = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const byte = parseInt(hex.substr((y * bpr + (x >> 3)) * 2, 2), 16);
        bits[y * w + x] = (byte >> (7 - (x & 7))) & 1;
      }
    }
    glyphs.set(Number(cp), { dw, w, h, xo, yo, bits });
  }
  f = { cap: src.cap, glyphs };
  faces.set(size, f);
  return f;
}

const glyphOf = (f: Face, ch: string): Glyph | undefined => f.glyphs.get(ch.codePointAt(0)!) ?? f.glyphs.get(63);

/** 글자 폭(px) */
export function labelWidth(text: string, size: FontSize = 11): number {
  const f = face(size);
  let w = 0;
  for (const ch of text) w += glyphOf(f, ch)?.dw ?? 0;
  return w;
}

/** 글자 한 줄이 위에서 차지하는 높이(대문자/한글 높이). 받침과 g,p 꼬리는 그 아래로 조금 더 나온다. */
export const lineHeight = (size: FontSize): number => face(size).cap;

/** (x, y)는 글자 상단 좌표. 한 픽셀씩 채우므로 확대해도 선명하다. */
export function drawLabel(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color = '#ffffff', size: FontSize = 11): void {
  const f = face(size);
  const baseline = Math.round(y) + f.cap;
  let cx = Math.round(x);
  ctx.fillStyle = color;
  for (const ch of text) {
    const g = glyphOf(f, ch);
    if (!g) continue;
    const top = baseline - (g.yo + g.h);
    for (let gy = 0; gy < g.h; gy++) {
      let run = -1;
      for (let gx = 0; gx <= g.w; gx++) {
        const on = gx < g.w && g.bits[gy * g.w + gx] === 1;
        if (on && run < 0) run = gx;
        else if (!on && run >= 0) { ctx.fillRect(cx + g.xo + run, top + gy, gx - run, 1); run = -1; }
      }
    }
    cx += g.dw;
  }
}
