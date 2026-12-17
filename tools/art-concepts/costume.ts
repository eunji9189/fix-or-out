/**
 * 뽑기 전용 코스튬 세트 7종 시안 페이지 (2026-12-17 컨펌 후 게임 코드로 이식됨).
 * 그림은 src/core/CostumeArt.ts(레이어)와 HairArt.ts(전용 머리)를 그대로 쓴다.
 */
import { drawChar, LOOKS, lookWithOutfit, type CharLook } from '../../src/core/PixelArt';
import { COSTUMES, type CostumeDef } from '../../src/core/CostumeArt';
import { HAIRS } from '../../src/core/HairArt';
import { ITEMS } from '../../src/config/items';

type Facing = 'down' | 'left' | 'right' | 'up';
type G = 'M' | 'F';
const INK = '#231d1a';
const drawCostumed = (base: CharLook, def: CostumeDef | null, facing: Facing, frame: number, g: G = 'M', ownHair = false) =>
  drawChar(def ? { ...base, gender: g, costume: def.id, ownHair } : base, facing, frame);

// ---------------- 페이지 ----------------
const BG = '#e8d7c5', BG2 = '#d2c0ad';
function shadow(ctx: CanvasRenderingContext2D, ox: number, oy: number, s: number): void {
  ctx.fillStyle = 'rgba(35,29,26,0.35)';
  ctx.fillRect(ox + 7 * s, oy + 30 * s, 10 * s, 2 * s);
  ctx.fillRect(ox + 6 * s, oy + 31 * s, 12 * s, s);
}
function canvas(w: number, h: number, bg = BG): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  return [cv, ctx];
}
function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

const app = document.getElementById('app')!;
const MY_M = LOOKS.playerM, MY_F = LOOKS.playerF;
const SLOTS: [string, CharLook, G, boolean][] = [['남 · 전용 머리', MY_M, 'M', false], ['남 · 내 머리', MY_M, 'M', true], ['여 · 전용 머리', MY_F, 'F', false], ['여 · 내 머리', MY_F, 'F', true]];

// 1) 카드: 지금 더미(색만) vs 새 안 (전용 머리 / 내 머리, 남/여)
app.append(el('h2', '', '1. 지금 더미 vs 새 시안 (정면, 4배)'));
app.append(el('p', 'note', '점선 칸이 지금 게임의 더미(옷 색만 바뀜)입니다. 나머지는 왼쪽부터 남-전용 머리, 남-내 머리, 여-전용 머리, 여-내 머리. 내 머리는 캐릭터 만들기 기본 머리로 보여 줍니다.'));
const row = el('div', 'row');
for (const def of COSTUMES) {
  const card = el('div', 'card');
  const s = 4, cw = 26 * s, [cv, ctx] = canvas(cw * 5 + 8, 34 * s + 14);
  const item = ITEMS.find((it) => it.id === def.id)!;
  shadow(ctx, 0, s, s); drawChar(lookWithOutfit(MY_M, [item]), 'down', 0).draw(ctx, 0, s, s);
  ctx.strokeStyle = '#8a7a6a'; ctx.setLineDash([4, 3]); ctx.strokeRect(1, 1, cw - 2, 34 * s - 2);
  ctx.font = '11px Malgun Gothic, sans-serif'; ctx.fillStyle = INK; ctx.textAlign = 'center';
  ctx.fillText('지금 더미', cw / 2, 34 * s + 11);
  SLOTS.forEach(([name, look, g, own], i) => {
    const x = cw * (i + 1) + 8;
    shadow(ctx, x, s, s); drawCostumed(look, def, 'down', 0, g, own).draw(ctx, x, s, s);
    ctx.fillText(name, x + cw / 2, 34 * s + 11);
  });
  const hairNote = def.hair.M === def.hair.F ? `전용 머리: ${HAIRS[def.hair.M].label}` : `전용 머리: 남 ${HAIRS[def.hair.M].label} / 여 ${HAIRS[def.hair.F].label}`;
  card.append(cv, el('b', '', def.label), el('span', '', def.note), el('span', 'hair', hairNote));
  row.append(card);
}
app.append(row);

// 2) 전용 머리만 (코스튬 없이 기본 옷) - 정면/옆/뒤
app.append(el('h2', '', '2. 코스튬 전용 머리 11종 (머리만, 3배)'));
app.append(el('p', 'note', '후드 코스튬(공룡, 전기쥐, 클로이) 머리는 후드 구멍으로 보이는 앞머리 위주라 남녀 공용입니다.'));
{
  const hairs = [...new Set(COSTUMES.flatMap((d) => [d.hair.M, d.hair.F]))];
  const s = 3, cw = 26 * s, ch = 34 * s, per = 3, colW = cw * per + 12, cols = 4;
  const [cv, ctx] = canvas(cols * colW, Math.ceil(hairs.length / cols) * (ch + 18));
  ctx.font = '12px Malgun Gothic, sans-serif'; ctx.fillStyle = INK;
  hairs.forEach((h, i) => {
    const x0 = (i % cols) * colW, y0 = Math.floor(i / cols) * (ch + 18);
    const female = COSTUMES.some((d) => d.hair.F === h && d.hair.M !== h);
    const look = { ...(female ? MY_F : MY_M), hairId: h };
    (['down', 'left', 'up'] as Facing[]).forEach((f, k) => { shadow(ctx, x0 + k * cw, y0, s); drawCostumed(look, null, f, 0).draw(ctx, x0 + k * cw, y0, s); });
    ctx.fillStyle = INK; ctx.fillText(HAIRS[h].label, x0 + 4, y0 + ch + 12);
  });
  cv.className = 'scene';
  app.append(cv);
}

// 3) 전체 시트: 정면/왼쪽/오른쪽/뒤 x 서기+걷기 2프레임 (전용 머리)
app.append(el('h2', '', '3. 4방향 · 걷기 (전용 머리, 3배)'));
app.append(el('p', 'note', '게임에서 쓰는 12프레임 전부입니다. 홀수 줄은 남자, 짝수 줄은 여자.'));
{
  const s = 3, cw = 26, ch = 34, label = 130;
  const rows = COSTUMES.flatMap((d) => [[d, MY_M, 'M'], [d, MY_F, 'F']] as [CostumeDef, CharLook, G][]);
  const [cv, ctx] = canvas(label + 12 * cw * s, rows.length * ch * s);
  rows.forEach(([def, look, g], r) => {
    ctx.fillStyle = r % 4 < 2 ? BG : BG2; ctx.fillRect(0, r * ch * s, cv.width, ch * s);
    ctx.fillStyle = INK; ctx.font = '13px Malgun Gothic, sans-serif';
    if (r % 2 === 0) ctx.fillText(def.label, 6, r * ch * s + 22);
    (['down', 'left', 'right', 'up'] as Facing[]).forEach((f, fi) => [0, 1, 2].forEach((fr) => {
      const x = label + (fi * 3 + fr) * cw * s, y = r * ch * s + s;
      shadow(ctx, x, y, s); drawCostumed(look, def, f, fr, g).draw(ctx, x, y, s);
    }));
  });
  cv.className = 'scene';
  app.append(cv);
}

// 4) 실제 크기 느낌: 바닥 위 1배 캐릭터를 2배로
app.append(el('h2', '', '4. 근무 화면 크기 (게임 1배를 2배로 확대)'));
app.append(el('p', 'note', '사무실 바닥 위에서 작게 봤을 때 무엇인지 알아보이는지 확인용입니다. 위: 남, 아래: 여 (전용 머리).'));
{
  const s = 2, [cv, ctx] = canvas((COSTUMES.length + 1) * 30 * s, 76 * s, '#cfd2d9');
  for (let x = 0; x < cv.width; x += 16 * s) { ctx.fillStyle = '#c3c6ce'; ctx.fillRect(x, 0, s, cv.height); }
  ([[MY_M, 'M'], [MY_F, 'F']] as [CharLook, G][]).forEach(([look, g], r) => [null, ...COSTUMES].forEach((def, i) => {
    const x = i * 30 * s + 3 * s, y = (4 + r * 36) * s;
    shadow(ctx, x, y, s); drawCostumed(look, def, 'down', 0, g).draw(ctx, x, y, s);
  }));
  cv.className = 'scene';
  app.append(cv);
}
