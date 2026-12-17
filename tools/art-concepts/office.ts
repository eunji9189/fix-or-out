/** 근무 화면 톤 시안: 현재 / 액자+블루 HUD / +약한 푸른 보정 / +강한 푸른 보정 */
import { LOOKS, drawCharFrame } from '../../src/core/PixelArt';
import { drawLabel, labelWidth } from '../../src/core/Font';
import { gradeBlue } from '../../src/ui/MapGrade';
import { BLUE_FRAME, drawHudPlate, drawScreenFrame, framePalette, type FramePalette } from '../../src/ui/TitleArt';
import bgDefault from '../../src/assets/office/theme-default.png';
import bgSunset from '../../src/assets/office/theme-sunset.png';
import bgMagic from '../../src/assets/office/theme-magic.png';
import bgChristmas from '../../src/assets/office/theme-christmas.png';

const load = (src: string): Promise<HTMLImageElement> => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.src = src; });

function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, right: boolean, blue: boolean, pal: FramePalette, color = '#ffffff'): void {
  const w = labelWidth(text, 11) + 6, px = right ? x - w : x;
  ctx.save(); ctx.translate(px, y);
  if (blue) drawHudPlate(ctx, w, 16, pal); else { ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(0, 0, w, 16); }
  drawLabel(ctx, text, 3, 1, color, 11);
  ctx.restore();
}

function scene(img: HTMLImageElement, strength: number, blue: boolean, frame: boolean, theme = 'default'): HTMLCanvasElement {
  const pal = blue ? framePalette(theme) : BLUE_FRAME;
  const cv = document.createElement('canvas'); cv.width = 480; cv.height = 270;
  const ctx = cv.getContext('2d')!; ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#10213f'; ctx.fillRect(0, 0, 480, 270);
  ctx.drawImage(gradeBlue(img, 480, 260, strength), 0, 0);
  drawCharFrame(ctx, LOOKS.playerM, 'down', 0, 134, 128);
  drawCharFrame(ctx, LOOKS.boss, 'left', 0, 380, 28);
  label(ctx, '2일차 연구원  평판 56', 5, 5, false, blue, pal);
  label(ctx, '09:22  점수 0  완료 0  상사처리 0', 475, 5, true, blue, pal);
  label(ctx, '대상: -  ESC: 정지', 5, 249, false, blue, pal);
  label(ctx, '보드 3   GPU 1', 475, 249, true, blue, pal);
  label(ctx, '체력 100/100   스트레스 0', 475, 231, true, blue, pal);
  if (frame) drawScreenFrame(ctx, pal);
  return cv;
}
function add(host: string, cv: HTMLCanvasElement, cap: string): void {
  const fig = document.createElement('figure'); const fc = document.createElement('figcaption'); fc.textContent = cap;
  fig.append(cv, fc); document.getElementById(host)!.appendChild(fig);
}
void (async () => {
  const [d, s, m, c] = await Promise.all([bgDefault, bgSunset, bgMagic, bgChristmas].map(load));
  add('main', scene(d, 0, false, false), '현재 (검정 반투명 HUD, 액자 없음)');
  add('main', scene(d, 0, true, true), 'A. 액자 + 블루 HUD (맵 그림 그대로)');
  add('main', scene(d, 0.35, true, true), 'B. A + 맵 약한 푸른 보정');
  add('main', scene(d, 0.6, true, true), 'C. A + 맵 강한 푸른 보정');
  add('themes', scene(s, 0.35, true, true, 'sunset'), 'B안 — 노을');
  add('themes', scene(m, 0.35, true, true, 'magic'), 'B안 — 마법의 밤');
  add('themes', scene(c, 0.35, true, true, 'christmas'), 'B안 — 크리스마스');
  add('themes', scene(d, 0.35, true, true), 'B안 — 기본');
})();
