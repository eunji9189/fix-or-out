/**
 * 맵 그림(PNG)을 블루 UI 톤에 맞게 한 번 색 보정한다.
 * 어두운 곳은 짙은 남색, 밝은 곳은 연한 하늘색 쪽으로 당기되, 채도가 높은 색(금색 자물쇠, 주황 주차선, 꽃 등)은 덜 건드려서 포인트 색이 살아 있게 한다.
 */
const SHADOW = [12, 30, 78], MID = [58, 104, 178], LIGHT = [222, 240, 255];

/** strength 0 = 원본, 1 = 거의 푸른 단색조 */
export function gradeBlue(src: CanvasImageSource, w: number, h: number, strength: number): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(src, 0, 0, w, h);
  if (strength <= 0) return cv;
  const img = ctx.getImageData(0, 0, w, h), d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    const r = d[i], g = d[i + 1], b = d[i + 2];
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    const sat = mx === 0 ? 0 : (mx - mn) / mx;
    const L = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    const t = Math.min(1, L * 1.1);
    const lo = t < 0.5 ? SHADOW : MID, hi = t < 0.5 ? MID : LIGHT, f = t < 0.5 ? t * 2 : (t - 0.5) * 2;
    const k = strength * (1 - 0.65 * Math.min(1, sat * 1.4)); // 선명한 색은 덜 바꾼다
    for (let c = 0; c < 3; c++) {
      const toned = lo[c] + (hi[c] - lo[c]) * f;
      d[i + c] = Math.round(d[i + c] * (1 - k) + toned * k);
    }
  }
  ctx.putImageData(img, 0, 0);
  return cv;
}
