/**
 * 퇴사 / 게임 클리어 화면 애니메이션 (Phaser 없이 2D 캔버스에만 그린다).
 * - 퇴사: 노을 진 사무실에서 짐 상자를 든 주인공이 동료들의 배웅을 받으며 출구로 걸어 나간다.
 * - 게임 클리어: 폭죽과 빛줄기 속에 주인공이 레드카펫 위에서 점프하고 왕관을 쓴다.
 * 시간 t는 장면이 시작된 뒤 흐른 ms. 기록 패널은 EndScene이 ScreenCanvas로 얹는다. 좌표는 480x270 기준.
 */
import type { Facing } from '../config/assets';
import { GAME_HEIGHT, GAME_WIDTH } from '../config/constants';
import { LOOKS, mixHex } from '../core/PixelArt';
import {
  drawActor, drawCloud, drawDoor, drawFloor, drawTitleText, fillR, glint, headTop, lerp, puff, seg, sign, smooth, speech, stars, sweat, walkFrame,
  type Cast, type Ctx,
} from './TitleArt';

const W = GAME_WIDTH, H = GAME_HEIGHT;
const FLOOR_Y = 200;
const GROUND_F = 220; // 앞줄 발 위치
const GROUND_B = 210; // 뒷줄 발 위치
const PI = Math.PI;

/** 퇴사 / 클리어 장면이 끝나고 기록 패널이 올라오기 시작하는 시각(ms) */
export const RESIGN_PANEL_MS = 7000;
export const CLEAR_PANEL_MS = 5600;
const PANEL_RISE_MS = 700;

const easeOut = (p: number): number => 1 - (1 - p) * (1 - p) * (1 - p);
const easeInOut = (p: number): number => (p < 0.5 ? 2 * p * p : 1 - 2 * (1 - p) * (1 - p));
const bounceOut = (p: number): number => {
  if (p < 1 / 2.75) return 7.5625 * p * p;
  if (p < 2 / 2.75) { const q = p - 1.5 / 2.75; return 7.5625 * q * q + 0.75; }
  if (p < 2.5 / 2.75) { const q = p - 2.25 / 2.75; return 7.5625 * q * q + 0.9375; }
  const q = p - 2.625 / 2.75;
  return 7.5625 * q * q + 0.984375;
};

/** 기록 패널이 얼마나 올라왔는가 (0: 아직 / 1: 다 올라옴) */
export const panelRise = (t: number, startMs: number): number => easeOut(seg(t, startMs, startMs + PANEL_RISE_MS));

// ---------------------------------------------------------------- 공통 도구
type Stop = [at: number, color: string];
function gradientAt(stops: readonly Stop[], f: number): string {
  for (let i = 1; i < stops.length; i++) {
    const [a, ca] = stops[i - 1], [b, cb] = stops[i];
    if (f <= b) return mixHex(ca, cb, Math.max(0, (f - a) / (b - a)));
  }
  return stops[stops.length - 1][1];
}
/** 위에서 아래로 4픽셀 띠 그라데이션 */
function bandedSky(c: Ctx, stops: readonly Stop[], h: number): void {
  for (let y = 0; y < h; y += 4) fillR(c, 0, y, W, 4, gradientAt(stops, y / h));
}

/** 가볍게 떠다니는 알갱이 (꽃잎 / 색종이). dir=1이면 아래로, -1이면 위로 */
function drifters(c: Ctx, t: number, cols: readonly string[], count: number, speed: number, big = 2): void {
  for (let i = 0; i < count; i++) {
    const sp = speed * (0.6 + (i % 4) * 0.22);
    const y = (((i * 37) % H) + t * sp) % (H + 12) - 6;
    const x = (i * 71 + Math.sin(t / 700 + i) * 14 + t * 0.012 * (1 + (i % 3))) % (W + 10);
    const flip = Math.floor(t / 260 + i) % 2;
    fillR(c, x, y, big + flip, big + 1 - flip, cols[i % cols.length]);
  }
}

function drawBox(c: Ctx, cx: number, cy: number, face: Facing): void {
  const s = 3;
  const w = (face === 'left' || face === 'right' ? 8 : 10) * s, h = 7 * s;
  const x = Math.round(cx - w / 2), y = Math.round(cy - h / 2);
  fillR(c, x + 5, y - 7, 2, 7, '#2f9e55'); fillR(c, x + 2, y - 5, 4, 2, '#4cc06a'); fillR(c, x + 7, y - 6, 5, 2, '#4cc06a'); // 삐죽 나온 화분 잎
  fillR(c, x - 1, y - 1, w + 2, h + 2, '#4a2e17');
  fillR(c, x, y, w, h, '#b9854f');
  fillR(c, x, y, w, 2 * s / 2, '#d9a86a');
  fillR(c, x + w / 2 - 2, y, 4, h, '#e8cf9a'); // 박스 테이프
  fillR(c, x, y + h - 2, w, 2, '#8a5d33');
}

/** 짐 상자를 들고 있는 주인공 (상자는 앞에 들고, 뒷모습이면 가려진다) */
function drawCarrier(c: Ctx, look: Cast['hero'], p: { x: number; face: Facing; frame: number; lift?: number; rot?: number; ground?: number }, box = true): void {
  const ground = p.ground ?? GROUND_F, lift = p.lift ?? 0;
  drawActor(c, look, { x: p.x, ground, scale: 3, facing: p.face, frame: p.frame, lift, rot: p.rot });
  if (!box || p.face === 'up') return;
  const off = p.face === 'left' ? -14 : p.face === 'right' ? 14 : 0;
  drawBox(c, p.x + off, ground - lift - 36, p.face);
}

// ---------------------------------------------------------------- 퇴사
/**
 * 퇴사 장면 타임라인
 *   0~0.6s 페이드인 / 0.9~2.5s 동료들에게 인사(꾸벅) / 3.0~5.3s 상자를 들고 출구로 걸어감
 *   5.3~6.0s 돌아서서 손 흔들기 / 6.0~7.0s 문 안으로 사라짐 / 이후 어두워지며 제목 + 기록 패널
 */
export function drawResignScene(c: Ctx, t: number, cast: Cast): void {
    // ---- 노을 하늘과 해 ----
  bandedSky(c, [[0, '#3b2a6e'], [0.45, '#c9566f'], [0.8, '#ff9a62'], [1, '#ffd08a']], FLOOR_Y);
  const sunY = 150 + Math.min(t, 7000) / 7000 * 26;
  const sun: [number, string][] = [[46, '#e9798a'], [38, '#ff9d6e'], [30, '#ffc27a'], [23, '#ffe6a8']];
  for (const [r, col] of sun) disc2(c, 250, sunY, r, col);
  c.globalAlpha = 0.8;
  drawCloud(c, (60 + t * 0.012) % (W + 160) - 80, 52, 1);
  drawCloud(c, (300 + t * 0.008) % (W + 160) - 80, 96, 1);
  c.globalAlpha = 1;
  drawFloor(c);
  c.fillStyle = 'rgba(255,128,80,0.30)'; c.fillRect(0, FLOOR_Y - 5, W, H - FLOOR_Y + 5); // 노을빛이 바닥에도 번진다

  // ---- 출구 ----
  const DOOR_X = 24, DOOR_CX = DOOR_X + 32;
  drawDoor(c, DOOR_X, GROUND_B);
  const glow = 0.12 + 0.8 * seg(t, 5900, 6700) * (1 - seg(t, 6900, 7800));
  c.fillStyle = `rgba(255,244,190,${glow.toFixed(3)})`; c.fillRect(DOOR_X + 12, GROUND_B - 58, 40, 58);
  sign(c, DOOR_CX, 112, '출구', 'blue', t);

  // ---- 배웅하는 사람들 (오른쪽) ----
  const hop = (phase: number, amp: number): number => (t > 3000 && t < 5600 ? Math.abs(Math.sin(t / 170 + phase)) * amp : 0);
  const clientX = 296, subX = 352, bossX = 414;
  drawActor(c, cast.client, { x: clientX, ground: GROUND_B, scale: 2, facing: 'down', frame: 0, lift: hop(0, 4) });
  drawActor(c, cast.sub, { x: subX, ground: GROUND_B, scale: 2, facing: 'down', frame: 0, lift: hop(1.7, 6) });
  drawActor(c, cast.boss, { x: bossX, ground: GROUND_F, scale: 3, facing: 'left', frame: 0, lift: t > 3000 && t < 5600 ? Math.floor(t / 300) % 2 : 0 });
  if (t > 2500) { // 부하가 눈물을 글썽인다
    sweat(c, subX - 7, headTop(GROUND_B, 2) + 12, t); sweat(c, subX + 8, headTop(GROUND_B, 2) + 12, t + 400);
  }

  // ---- 주인공 ----
  let hx = 250, face: Facing = 'down', frame = 0, lift = 0, rot = 0, alpha = 1, ground = GROUND_F;
  if (t < 900) { /* 정면으로 서 있다 */ }
  else if (t < 1500) face = 'right';
  else if (t < 2500) { face = 'right'; rot = Math.sin(seg(t, 1500, 2500) * PI) * 0.4; }
  else if (t < 3000) face = 'right';
  else if (t < 5300) { const p = seg(t, 3000, 5300); hx = lerp(250, 62, easeInOut(p)); face = 'left'; frame = walkFrame(t, 170); lift = Math.abs(Math.sin(t / 170 * PI)) * 1.5; }
  else if (t < 6000) { hx = 62; face = 'down'; lift = Math.abs(Math.sin(seg(t, 5300, 6000) * PI * 2)) * 9; }
  else if (t < 7000) { const p = seg(t, 6000, 7000); hx = 62; face = 'up'; frame = walkFrame(t, 190); ground = GROUND_F - p * 9; alpha = 1 - p; }
  else alpha = 0;
  if (alpha > 0) { c.globalAlpha = alpha; drawCarrier(c, cast.hero, { x: hx, face, frame, lift, rot, ground }); c.globalAlpha = 1; }

  // ---- 말풍선 ----
  const bossTop = headTop(GROUND_F, 3) - 6;
  if (t >= 1000 && t < 2900) speech(c, bossX - 26, bossTop, '그동안 수고했네', '#1a3f8c');
  if (t >= 2700 && t < 4600) speech(c, subX - 14, headTop(GROUND_B, 2) - 6, '잘 가요!', '#c2185b');
  if (t >= 5300 && t < 6200) speech(c, hx + 6, headTop(GROUND_F, 3, lift) - 6, '안녕!', '#c2185b');
  if (t >= 2000 && t < 2900) { puff(c, hx - 40, GROUND_F - 100 - (t - 2000) / 40, 3, '#ffffff'); }

  // ---- 떠도는 꽃잎 ----
  drifters(c, t, ['#ffd0dc', '#ffffff', '#ffb3c6'], 20, 0.032);

  // ---- 처음 페이드인 / 마지막에 어두워지며 제목 ----
  if (t < 600) { c.fillStyle = `rgba(0,0,0,${(1 - t / 600).toFixed(3)})`; c.fillRect(0, 0, W, H); }
  if (t > 6800) {
    c.fillStyle = `rgba(20,8,40,${(0.62 * seg(t, 6800, 7500)).toFixed(3)})`; c.fillRect(0, 0, W, H);
    const p = seg(t, 6700, 7500);
    drawTitleText(c, '퇴사', W / 2, Math.round(lerp(-70, 12, bounceOut(p))), 3, ['#ffd0d6', '#ff4f6a'], p >= 1 ? t : 0);
    if (p >= 1) for (let i = 0; i < 4; i++) glint(c, [150, 322, 206, 276][i], [26, 34, 56, 18][i], Math.floor(t / 200 + i * 2) % 4 === 0 ? 3 : 1, '#ffe6ec');
  }
}

/** 원 (TitleArt의 disc와 같은 모양, 소수 좌표 허용) */
function disc2(c: Ctx, cx: number, cy: number, r: number, col: string): void {
  c.fillStyle = col;
  const x0 = Math.round(cx), y0 = Math.round(cy);
  for (let dy = -r; dy <= r; dy++) {
    const w = Math.floor(Math.sqrt(r * r - dy * dy + 0.5));
    c.fillRect(x0 - w, y0 + dy, w * 2 + 1, 1);
  }
}

// ---------------------------------------------------------------- 게임 클리어
let rayAngle: Float32Array | null = null;
let rayLo: Uint32Array | null = null, rayHi: Uint32Array | null = null;
let rayImg: ImageData | null = null;
const RAY_CX = 240, RAY_CY = 150, RAY_BANDS = 16;
const pack = (hex: string): number => { const n = parseInt(hex.slice(1), 16); return (255 << 24) | ((n & 255) << 16) | (((n >> 8) & 255) << 8) | ((n >> 16) & 255); };
const CLEAR_SKY: readonly Stop[] = [[0, '#16286e'], [0.55, '#5c4cc4'], [1, '#ffcf6e']];

/** 금빛 빛줄기가 천천히 도는 하늘 */
function drawRays(c: Ctx, t: number): void {
  if (!rayAngle) {
    rayAngle = new Float32Array(W * FLOOR_Y);
    for (let y = 0; y < FLOOR_Y; y++) for (let x = 0; x < W; x++) rayAngle[y * W + x] = (Math.atan2(y - RAY_CY, x - RAY_CX) + PI) / (PI * 2);
    rayLo = new Uint32Array(FLOOR_Y); rayHi = new Uint32Array(FLOOR_Y);
    for (let y = 0; y < FLOOR_Y; y++) {
      const base = gradientAt(CLEAR_SKY, Math.floor((y / FLOOR_Y) * 12) / 12);
      rayLo[y] = pack(base); rayHi[y] = pack(mixHex(base, '#fff2b0', 0.2));
    }
  }
  if (!rayImg) rayImg = c.createImageData(W, FLOOR_Y);
  const px = new Uint32Array(rayImg.data.buffer), ang = rayAngle, lo = rayLo!, hi = rayHi!;
  const rot = t / 45000;
  for (let y = 0; y < FLOOR_Y; y++) {
    const a = lo[y], b = hi[y];
    for (let x = 0, i = y * W; x < W; x++, i++) px[i] = (Math.floor((ang[i] + rot) * RAY_BANDS) & 1) ? b : a;
  }
  c.putImageData(rayImg, 0, 0);
}

/** 폭죽 한 발: age(ms)가 0~1600 사이일 때만 보인다. 바깥 고리와 안쪽 고리가 꼬리를 끌며 퍼진다. */
function firework(c: Ctx, cx: number, cy: number, age: number, cols: readonly string[]): void {
  if (age < 0 || age > 1600) return;
  if (age < 200) { // 쏘아 올린 불꽃이 터지기 직전의 번쩍임
    const r = 3 + Math.round(age / 18);
    disc2(c, cx, cy, r, '#fff6a8'); disc2(c, cx, cy, Math.max(1, r - 3), '#ffffff');
    return;
  }
  const fade = age > 1000 ? 1 - (age - 1000) / 600 : 1;
  const at = (s: number, a: number, sp: number): [number, number] => {
    const e = easeOut(Math.min(1, s * 1.25));
    return [cx + Math.cos(a) * sp * e, cy + Math.sin(a) * sp * e + 30 * s * s];
  };
  const shell = (n: number, sp: number, off: number, colA: string, colB: string): void => {
    for (let k = 0; k < n; k++) {
      const a = (k / n) * PI * 2 + off;
      for (let j = 4; j >= 0; j--) { // 꼬리: 조금 전 위치에 점점 작게
        const s = Math.max(0, age - 200 - j * 45) / 1000;
        if (s <= 0) continue;
        const [x, y] = at(s, a, sp);
        const sz = j === 0 ? (fade > 0.5 ? 4 : 3) : j < 3 ? 2 : 1;
        fillR(c, x - sz / 2, y - sz / 2, sz, sz, j === 0 ? (k % 2 ? colA : colB) : (k % 2 ? colB : colA));
      }
    }
  };
  const age2 = age - 200;
  shell(20, 78, 0, cols[0], cols[1]);
  if (age2 > 150) shell(12, 46, PI / 12, cols[2], cols[1]);
  if (fade > 0.6) glint(c, cx, cy, Math.max(1, Math.round(5 * fade)), '#fff6a8');
}
const FIREWORKS: { x: number; y: number; at: number; cols: string[] }[] = [
  { x: 84, y: 74, at: 1200, cols: ['#ff6b6b', '#ffd84d', '#ffffff'] },
  { x: 396, y: 64, at: 1900, cols: ['#7fd0ff', '#ffffff', '#b8a4ff'] },
  { x: 168, y: 46, at: 2700, cols: ['#6be08a', '#ffd84d', '#ffffff'] },
  { x: 326, y: 92, at: 3300, cols: ['#ff9ad5', '#ffffff', '#ffd84d'] },
];
const FIREWORK_CYCLE = 4400;

/** 금빛 왕관 (가운데 x, 아래 y 기준) */
function drawCrown(c: Ctx, cx: number, bottom: number): void {
  const x = Math.round(cx - 12), y = Math.round(bottom - 17);
  fillR(c, x - 1, y + 4, 26, 14, '#5a3a06');
  for (const px of [0, 9, 18]) fillR(c, x + px - 1, y - 1, 8, 7, '#5a3a06'); // 뾰족한 세 봉우리 테두리
  fillR(c, x, y + 5, 24, 11, '#ffd24d');
  for (const px of [0, 9, 18]) fillR(c, x + px, y, 6, 6, '#ffd24d');
  fillR(c, x, y + 5, 24, 2, '#fff3b0');
  fillR(c, x, y + 14, 24, 2, '#b8791b');
  fillR(c, x + 10, y + 8, 4, 4, '#e0475c'); fillR(c, x + 3, y + 9, 3, 3, '#4aa0ff'); fillR(c, x + 18, y + 9, 3, 3, '#6be08a');
}

/**
 * 클리어 장면 타임라인
 *   0~1.7s 주인공이 레드카펫으로 걸어 들어옴 / 2.0~2.8s 점프 + 회전 / 2.8~3.4s 왕관이 내려앉음
 *   3.3s~ "본부장 엔딩" 제목 / 5.6s~ 기록 패널. 폭죽과 색종이는 계속 터진다.
 */
export function drawClearScene(c: Ctx, t: number, cast: Cast): void {
  drawRays(c, t);
  drawCloud(c, (40 + t * 0.01) % (W + 160) - 80, 118, 1);
  drawCloud(c, (330 + t * 0.007) % (W + 160) - 80, 86, 1);
  for (const f of FIREWORKS) if (t >= f.at) firework(c, f.x, f.y, (t - f.at) % FIREWORK_CYCLE, f.cols);

  // ---- 바닥과 레드카펫 ----
  drawFloor(c);
  c.fillStyle = 'rgba(255,200,90,0.16)'; c.fillRect(0, FLOOR_Y - 5, W, H - FLOOR_Y + 5);
  const CX = 240;
  fillR(c, CX - 74, FLOOR_Y, 148, H - FLOOR_Y, '#5a1020');
  fillR(c, CX - 72, FLOOR_Y, 144, H - FLOOR_Y, '#b01e3a');
  fillR(c, CX - 66, FLOOR_Y, 4, H - FLOOR_Y, '#d63a58'); fillR(c, CX + 62, FLOOR_Y, 4, H - FLOOR_Y, '#8a1530');
  fillR(c, CX - 72, FLOOR_Y, 3, H - FLOOR_Y, '#ffd24d'); fillR(c, CX + 69, FLOOR_Y, 3, H - FLOOR_Y, '#ffd24d');

  // ---- 박수 치는 사람들 ----
  const cheering = t > 1700;
  const hop = (phase: number, amp: number): number => (cheering ? Math.abs(Math.sin(t / 190 + phase)) * amp : 0);
  drawActor(c, cast.client, { x: 150, ground: GROUND_B, scale: 2, facing: 'down', frame: 0, lift: hop(0.5, 6) });
  drawActor(c, LOOKS.dispatcher, { x: 330, ground: GROUND_B, scale: 2, facing: 'down', frame: 0, lift: hop(2.2, 6) });
  drawActor(c, cast.boss, { x: 92, ground: GROUND_F, scale: 3, facing: 'right', frame: 0, lift: hop(1.1, 8) });
  drawActor(c, cast.sub, { x: 388, ground: GROUND_F, scale: 3, facing: 'left', frame: 0, lift: hop(2.9, 10) });

  // ---- 주인공 ----
  let hx = CX, face: Facing = 'down', frame = 0, lift = 0, rot = 0;
  if (t < 1700) { hx = lerp(-40, CX, easeOut(seg(t, 0, 1700))); face = 'right'; frame = t < 1650 ? walkFrame(t, 150) : 0; }
  else if (t < 2000) { /* 정면 */ }
  else if (t < 2800) { const p = seg(t, 2000, 2800); lift = Math.sin(p * PI) * 44; rot = p * PI * 2; }
  else if (t < 3400) { lift = Math.abs(Math.sin(seg(t, 2800, 3400) * PI)) * 5 * (1 - seg(t, 2800, 3400)); }
  else lift = Math.max(0, Math.sin(t / 420)) * 7;
  drawActor(c, cast.hero, { x: hx, ground: GROUND_F, scale: 3, facing: face, frame, lift, rot });
  const top = headTop(GROUND_F, 3, lift);
  if (t >= 2000 && t < 2900) stars(c, hx, top + 20, t, 34);
  if (t >= 2800) { // 왕관이 위에서 내려앉아 한 번 튕긴다
    const p = seg(t, 2800, 3300);
    const crownBottom = top + 8 - (1 - bounceOut(p)) * 70;
    drawCrown(c, hx, crownBottom);
    if (p >= 1) glint(c, hx + 9, top - 12, Math.floor(t / 300) % 3 + 1, '#ffffff');
  }

  // ---- 말풍선 ----
  if (t >= 3200 && t < 5200) speech(c, 92, headTop(GROUND_F, 3) - 6, '축하하네!', '#1a3f8c');
  if (t >= 3900 && t < 5600) speech(c, 388, headTop(GROUND_F, 3) - 6, '본부장님!', '#c2185b');
  if (t >= 4600 && t < 6200) speech(c, 330, headTop(GROUND_B, 2) - 6, '최고예요', '#1d8a4a');

  // ---- 색종이 ----
  if (t > 1700) {
    const n = Math.min(46, Math.floor((t - 1700) / 40));
    drifters(c, t, ['#ff6b6b', '#ffd84d', '#6be08a', '#7fd0ff', '#ffffff', '#ff9ad5'], n, 0.075, 3);
  }

  // ---- 제목 + 어두워짐 ----
  if (t < 500) { c.fillStyle = `rgba(0,0,0,${(1 - t / 500).toFixed(3)})`; c.fillRect(0, 0, W, H); }
  if (t > 5400) { c.fillStyle = `rgba(10,16,52,${(0.55 * seg(t, 5400, 6100)).toFixed(3)})`; c.fillRect(0, 0, W, H); }
  if (t > 3300) {
    const p = seg(t, 3300, 4100);
    drawTitleText(c, '본부장 엔딩', W / 2, Math.round(lerp(-70, 12, bounceOut(p))), 3, ['#fff08a', '#ffa21f'], p >= 1 ? t : 0);
  }
  smooth(c);
}
