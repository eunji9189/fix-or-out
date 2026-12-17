/**
 * 타이틀 화면 그래픽 (Phaser 없이 2D 캔버스에만 그린다 → 게임 TitleScene과 시안 페이지가 같은 코드를 쓴다).
 * 블루톤 하늘 + 돌아가는 빛줄기, 통통 튀는 로고, 코믹 한 컷 애니메이션(고칠래? → 펑! → 나갈래? → 상사에게 붙잡힘 → 고침),
 * 금장식 모서리의 푸른 테두리 패널을 제공한다. 모든 좌표는 480x270 기준 정수 픽셀.
 */
import type { Facing } from '../config/assets';
import { CHAR_H, CHAR_W, GAME_HEIGHT, GAME_WIDTH } from '../config/constants';
import { drawLabel, labelWidth, type FontSize } from '../core/Font';
import { LOOKS, PAL, drawChar, mixHex, shade, tilePx, type CharLook } from '../core/PixelArt';
import type { TileName } from '../config/assets';

const W = GAME_WIDTH, H = GAME_HEIGHT;
const FLOOR_Y = 200; // 바닥이 시작하는 줄
const GROUND_F = 220; // 앞줄 캐릭터 발 위치
const GROUND_B = 210; // 뒷줄 캐릭터/소품 발 위치
export const CYCLE_MS = 13000;

// ---------------------------------------------------------------- 공통 도구
export type Ctx = CanvasRenderingContext2D;
export const fillR = (c: Ctx, x: number, y: number, w: number, h: number, col: string): void => { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), w, h); };
export const lerp = (a: number, b: number, p: number): number => a + (b - a) * p;
export const seg = (t: number, a: number, b: number): number => Math.max(0, Math.min(1, (t - a) / (b - a)));
export const walkFrame = (ms: number, period = 140): number => 1 + (Math.floor(ms / period) % 2);

/** 안티앨리어싱 없는 원 */
export function disc(c: Ctx, cx: number, cy: number, r: number, col: string): void {
  c.fillStyle = col;
  const x0 = Math.round(cx), y0 = Math.round(cy);
  for (let dy = -r; dy <= r; dy++) {
    const w = Math.floor(Math.sqrt(r * r - dy * dy + 0.5));
    c.fillRect(x0 - w, y0 + dy, w * 2 + 1, 1);
  }
}
/** 십자 반짝이 */
export function glint(c: Ctx, cx: number, cy: number, r: number, col = '#ffffff'): void {
  fillR(c, cx - r, cy, r * 2 + 1, 1, col);
  fillR(c, cx, cy - r, 1, r * 2 + 1, col);
  if (r > 2) fillR(c, cx - 1, cy - 1, 3, 3, col);
}

const canvasCache = new Map<string, HTMLCanvasElement>();
function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  return cv;
}
export function tileCanvas(name: TileName): HTMLCanvasElement {
  const key = `tile:${name}`;
  let cv = canvasCache.get(key);
  if (!cv) { cv = makeCanvas(16, 16); tilePx(name).draw(cv.getContext('2d')!, 0, 0); canvasCache.set(key, cv); }
  return cv;
}
const spriteCache = new WeakMap<CharLook, Map<string, HTMLCanvasElement>>();
export function sprite(look: CharLook, facing: Facing, frame: number): HTMLCanvasElement {
  let m = spriteCache.get(look);
  if (!m) { m = new Map(); spriteCache.set(look, m); }
  const key = `${facing}${frame}`;
  let cv = m.get(key);
  if (!cv) { cv = makeCanvas(CHAR_W, CHAR_H); drawChar(look, facing, frame).draw(cv.getContext('2d')!, 0, 0); m.set(key, cv); }
  return cv;
}
export const smooth = (c: Ctx): void => { c.imageSmoothingEnabled = false; };

// ---------------------------------------------------------------- 블루톤 하늘 (돌아가는 빛줄기)
const SKY_TOP = '#1d4fae', SKY_BOT = '#8fd3ff';
const BANDS = 18;
let angle: Float32Array | null = null;
let rowA: Uint32Array | null = null, rowB: Uint32Array | null = null;
const pack = (hex: string): number => { const n = parseInt(hex.slice(1), 16); return (255 << 24) | ((n & 255) << 16) | (((n >> 8) & 255) << 8) | ((n >> 16) & 255); };

function skyTables(): void {
  if (angle) return;
  angle = new Float32Array(W * FLOOR_Y);
  for (let y = 0; y < FLOOR_Y; y++) for (let x = 0; x < W; x++) angle[y * W + x] = (Math.atan2(y - 150, x - 170) + Math.PI) / (Math.PI * 2);
  rowA = new Uint32Array(FLOOR_Y); rowB = new Uint32Array(FLOOR_Y);
  for (let y = 0; y < FLOOR_Y; y++) {
    const base = mixHex(SKY_TOP, SKY_BOT, Math.floor((y / FLOOR_Y) * 10) / 10); // 10단계 띠 그라데이션
    rowA[y] = pack(base); rowB[y] = pack(mixHex(base, '#ffffff', 0.13));
  }
}
let skyImg: ImageData | null = null;
function drawSky(c: Ctx, t: number): void {
  skyTables();
  if (!skyImg) skyImg = c.createImageData(W, FLOOR_Y);
  const px = new Uint32Array(skyImg.data.buffer), ang = angle!, A = rowA!, B = rowB!;
  const rot = t / 60000;
  for (let y = 0; y < FLOOR_Y; y++) {
    const a = A[y], b = B[y];
    for (let x = 0, i = y * W; x < W; x++, i++) px[i] = (Math.floor((ang[i] + rot) * BANDS) & 1) ? b : a;
  }
  c.putImageData(skyImg, 0, 0);
}

export function drawCloud(c: Ctx, x: number, y: number, s: number): void {
  const blobs: [number, number, number][] = [[0, 0, 9], [11, -5, 12], [24, -1, 10], [34, 2, 7], [12, 4, 9], [22, 5, 8]];
  for (const [dx, dy, r] of blobs) disc(c, x + dx * s, y + dy * s + 3, r * s, '#bfe0ff');
  for (const [dx, dy, r] of blobs) disc(c, x + dx * s, y + dy * s, r * s, '#ffffff');
}

export function drawFloor(c: Ctx): void {
  const tile = tileCanvas('floor');
  smooth(c);
  for (let y = FLOOR_Y; y < H; y += 32) for (let x = 0; x < W; x += 32) c.drawImage(tile, x, y, 32, 32);
  c.fillStyle = 'rgba(32,78,170,0.38)'; c.fillRect(0, FLOOR_Y, W, H - FLOOR_Y); // 푸른 톤으로
  fillR(c, 0, FLOOR_Y - 5, W, 5, '#16397a'); fillR(c, 0, FLOOR_Y - 5, W, 1, '#8fd3ff'); fillR(c, 0, FLOOR_Y, W, 1, '#0a1d4f'); // 걸레받이
}

// ---------------------------------------------------------------- 말풍선과 효과
export function bubble(c: Ctx, cx: number, bottom: number, w: number, h: number, paint: (x: number, y: number) => void, tint = '#ffffff', edge = '#0a1d4f'): void {
  const x = Math.round(cx - w / 2), y = Math.round(bottom - h);
  fillR(c, x + 1, y, w - 2, h, edge); fillR(c, x, y + 1, w, h - 2, edge);
  fillR(c, x + 2, y + 1, w - 4, h - 2, tint); fillR(c, x + 1, y + 2, w - 2, h - 4, tint);
  fillR(c, cx - 3, bottom, 7, 1, edge); fillR(c, cx - 2, bottom + 1, 5, 1, edge); fillR(c, cx - 1, bottom + 2, 3, 1, edge);
  fillR(c, cx - 2, bottom - 1, 5, 1, tint); fillR(c, cx - 1, bottom, 3, 1, tint);
  paint(x, y);
}
export function speech(c: Ctx, cx: number, bottom: number, text: string, color = '#c2185b'): void {
  const w = labelWidth(text, 11) + 12;
  bubble(c, cx, bottom, w, 19, (x, y) => drawLabel(c, text, x + 6, y + 4, color, 11));
}

export function stars(c: Ctx, cx: number, cy: number, t: number, rx = 18): void {
  for (let i = 0; i < 3; i++) {
    const a = t / 180 + (i * Math.PI * 2) / 3;
    glint(c, cx + Math.cos(a) * rx, cy + Math.sin(a) * rx * 0.35, 3, i === 1 ? '#fff6a8' : '#ffd84d');
  }
}
export function sweat(c: Ctx, x: number, y: number, t: number): void {
  const k = Math.floor(t / 180) % 3;
  disc(c, x, y + k * 3, 2, '#bfe8ff'); fillR(c, x, y + k * 3 - 3, 1, 2, '#bfe8ff');
}
export function puff(c: Ctx, x: number, y: number, r: number, col: string): void { disc(c, x, y, r, col); disc(c, x - r / 3, y - r / 3, Math.max(1, Math.round(r / 2)), shade(col, 0.15)); }
export function burst(c: Ctx, cx: number, cy: number, p: number): void {
  const r = 8 + p * 30;
  const fade = p > 0.7;
  disc(c, cx, cy, Math.round(r), fade ? '#ffb347' : '#ff7a3d');
  disc(c, cx, cy, Math.round(r * 0.72), '#ffd84d');
  disc(c, cx, cy, Math.round(r * 0.4), '#ffffff');
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4, len = Math.round(r * 1.35);
    for (let i = Math.round(r * 0.7); i < len; i++) fillR(c, cx + Math.cos(a) * i, cy + Math.sin(a) * i, 3, 3, k % 2 ? '#ffd84d' : '#ff7a3d');
  }
}
export function confetti(c: Ctx, x0: number, y0: number, dt: number): void {
  if (dt < 0 || dt > 1500) return;
  const cols = ['#ff6b6b', '#ffd84d', '#6be08a', '#7fd0ff', '#ffffff', '#ff9ad5'];
  for (let i = 0; i < 26; i++) {
    const vx = Math.cos(i * 2.4) * (30 + (i % 5) * 18), vy = -70 - (i % 7) * 14;
    const s = dt / 1000;
    fillR(c, x0 + vx * s, y0 + vy * s + 130 * s * s, 3, 2 + (i % 2), cols[i % cols.length]);
  }
}

// ---------------------------------------------------------------- 캐릭터 그리기
export interface ActorPose { x: number; ground: number; scale: number; facing: Facing; frame: number; lift?: number; rot?: number }
export function drawActor(c: Ctx, look: CharLook, p: ActorPose): void {
  const s = p.scale, lift = p.lift ?? 0;
  const sh = Math.max(0.55, 1 - lift / 90);
  fillR(c, p.x - 5 * s * sh, p.ground - 1 * s, 10 * s * sh, s * 2, PAL.shadow);
  fillR(c, p.x - 6 * s * sh, p.ground, 12 * s * sh, s, PAL.shadow);
  smooth(c);
  c.save();
  c.translate(Math.round(p.x), Math.round(p.ground - lift - 15 * s));
  if (p.rot) c.rotate(p.rot);
  c.drawImage(sprite(look, p.facing, p.frame), -12 * s, -16 * s, CHAR_W * s, CHAR_H * s);
  c.restore();
}
/** 캐릭터 머리 위 y */
export const headTop = (ground: number, scale: number, lift = 0): number => Math.round(ground - lift - 31 * scale + 2 * scale);

// ---------------------------------------------------------------- 소품 (PC / 문)
export function drawPc(c: Ctx, x: number, bottom: number, state: 'err' | 'type' | 'broken' | 'fix' | 'ok', t: number, ms: number): void {
  const y = bottom - 64;
  smooth(c);
  c.drawImage(tileCanvas('pc'), x, y, 64, 64);
  const sx = x + 20, sy = y + 8; // 모니터 화면 24x16
  const blink = Math.floor(t / 380) % 2 === 0;
  if (state === 'err') {
    fillR(c, sx, sy, 24, 16, blink ? '#ff4d5e' : '#7a1f2e');
    drawLabel(c, 'BUG', sx + 4, sy + 4, '#ffffff', 7);
  } else if (state === 'type' || state === 'fix') {
    fillR(c, sx, sy, 24, 16, '#14306e');
    const off = Math.floor(t / 90) % 4;
    for (let i = 0; i < 4; i++) fillR(c, sx + 2, sy + 2 + ((i * 4 + off * 3) % 14), 6 + ((i * 7 + off) % 4) * 4, 2, state === 'fix' ? '#6be08a' : '#9fdcff');
  } else if (state === 'broken') {
    fillR(c, sx, sy, 24, 16, '#16171f');
    for (let i = 0; i < 16; i++) fillR(c, sx + 12 + [0, 1, 2, 1, 0, -1, -2, -1][i % 8], sy + i, 2, 1, '#cfd6e6'); // 금
    fillR(c, sx + 3, sy + 11, 8, 1, '#ffd84d');
  } else {
    fillR(c, sx, sy, 24, 16, '#34c76b');
    drawLabel(c, 'OK', sx + 7, sy + 4, '#ffffff', 7);
    if (Math.floor(t / 300) % 2 === 0) glint(c, sx + 22, sy + 1, 3);
  }
  if (state === 'type' && ms > 400) for (let i = 0; i < 3; i++) puff(c, x + 32 + ((t / 40 + i * 9) % 12) - 6, y - 4 - ((t / 40 + i * 7) % 26), 3, '#d9dde8');
  if (state === 'broken') for (let i = 0; i < 3; i++) {
    const k = (t / 55 + i * 19) % 60;
    puff(c, x + 30 + Math.sin(k / 6 + i) * 6, y - 2 - k, 4 + Math.floor(k / 20), i % 2 ? '#7d8190' : '#5b5f6e');
  }
}
export function drawDoor(c: Ctx, x: number, bottom: number): void {
  smooth(c);
  c.drawImage(tileCanvas('door'), x, bottom - 64, 64, 64);
}
export function sign(c: Ctx, cx: number, y: number, text: string, kind: 'blue' | 'red', t: number): void {
  const w = labelWidth(text, 9) + 14, x = Math.round(cx - w / 2);
  const bob = Math.round(Math.sin(t / 500 + cx) * 1);
  const col = kind === 'blue' ? ['#1a3f8c', '#3d86e8', '#bfe3ff'] : ['#8a1d2e', '#e0475c', '#ffd2d8'];
  fillR(c, cx - 14, y + bob + 15, 1, 10, '#0a1d4f'); fillR(c, cx + 14, y + bob + 15, 1, 10, '#0a1d4f'); // 매다는 줄
  fillR(c, x, y + bob, w, 17, '#0a1d4f'); fillR(c, x + 1, y + bob + 1, w - 2, 15, col[2]); fillR(c, x + 2, y + bob + 2, w - 4, 13, col[1]); fillR(c, x + 2, y + bob + 8, w - 4, 7, col[0]);
  fillR(c, x + 2, y + bob + 2, w - 4, 1, '#ffffff');
  drawLabel(c, text, x + 7, y + bob + 4, '#ffffff', 9);
}

// ---------------------------------------------------------------- 코믹 컷 타임라인
export interface Cast { hero: CharLook; boss: CharLook; sub: CharLook; client: CharLook }
export const defaultCast = (hero: CharLook = LOOKS.playerM): Cast => ({ hero, boss: LOOKS.boss, sub: LOOKS.sub, client: LOOKS.client });

const PC_X = 12, DOOR_X = 250;
const HERO_HOME = 160, HERO_PC = 116, BOSS_WAIT = 272;

function drawStage(c: Ctx, t: number, cast: Cast): void {
  const tc = t % CYCLE_MS;
  const PI = Math.PI;

  // ---- 주인공 ----
  let hx = HERO_HOME, hLift = 0, hRot = 0, hFace: Facing = 'down', hFrame = 0;
  let thought: 'pc' | 'door' | null = null;
  if (tc < 2200) {
    hFace = tc < 300 ? 'down' : tc < 800 ? 'left' : tc < 1300 ? 'right' : tc < 1750 ? 'left' : 'right';
    if (tc >= 300) thought = hFace === 'left' ? 'pc' : 'door';
  } else if (tc < 3600) { hx = lerp(HERO_HOME, HERO_PC, seg(tc, 2200, 3600)); hFace = 'left'; hFrame = walkFrame(tc); }
  else if (tc < 4800) { hx = HERO_PC + (Math.floor(tc / (tc > 4300 ? 40 : 90)) % 2 ? 1 : -1) * (tc > 4300 ? 2 : 1); hFace = 'left'; hFrame = 1 + (Math.floor(tc / 70) % 2); }
  else if (tc < 5400) { const p = seg(tc, 4800, 5400); hx = lerp(HERO_PC, 176, p); hLift = 4 * 52 * p * (1 - p); hRot = p * (PI * 2 + PI / 2); hFace = 'left'; }
  else if (tc < 6800) { hx = 176; hFace = 'left'; hRot = PI / 2; hLift = Math.abs(Math.sin(seg(tc, 5400, 5700) * PI * 2)) * 6 * (1 - seg(tc, 5400, 5700)); }
  else if (tc < 7000) { const p = seg(tc, 6800, 7000); hx = 176; hFace = 'right'; hRot = lerp(PI / 2, 0, p); hLift = Math.sin(p * PI) * 14; }
  else if (tc < 7400) { hx = lerp(176, 198, seg(tc, 7000, 7400)); hFace = 'right'; hFrame = walkFrame(tc, 70); }
  else if (tc < 7900) { const p = seg(tc, 7400, 7900); hx = 198 - 22 * (1 - (1 - p) * (1 - p)); hFace = 'right'; hLift = Math.sin(Math.min(1, p * 1.6) * PI) * 12; hRot = Math.sin(p * 22) * 0.12 * (1 - p); }
  else if (tc < 8800) { hx = 176; hFace = tc < 8400 ? 'right' : 'left'; }
  else if (tc < 10200) { hx = lerp(176, HERO_PC, seg(tc, 8800, 10200)); hFace = 'left'; hFrame = walkFrame(tc, 230); }
  else if (tc < 11600) { hx = HERO_PC + (Math.floor(tc / 80) % 2 ? 1 : -1); hFace = 'left'; hFrame = 1 + (Math.floor(tc / 90) % 2); }
  else if (tc < 12200) { hx = HERO_PC; hFace = 'down'; hLift = Math.abs(Math.sin(seg(tc, 11600, 12200) * PI * 2)) * 16; }
  else if (tc < 12900) { hx = lerp(HERO_PC, HERO_HOME, seg(tc, 12200, 12900)); hFace = 'right'; hFrame = walkFrame(tc, 120); }
  else { hx = HERO_HOME; hFace = 'down'; }

  // ---- 상사 ----
  // 상사는 '나갈래?' 문에서 뿅 튀어나오고, 일이 끝나면 문으로 돌아가 사라진다
  const doorX = DOOR_X + 32;
  let bx = BOSS_WAIT, bFace: Facing = 'left', bFrame = 0, bLift = 0;
  const bossOn = tc >= 5200 && tc < 12400;
  if (tc >= 5200 && tc < 5700) { const p = seg(tc, 5200, 5700); bx = lerp(doorX, BOSS_WAIT, p); bLift = Math.sin(p * PI) * 28; }
  else if (tc >= 5700 && tc < 7000) bx = BOSS_WAIT + (Math.floor(tc / 60) % 2 ? 1 : -1); // 부들부들
  else if (tc >= 8800 && tc < 10000) { bx = lerp(BOSS_WAIT, 206, seg(tc, 8800, 10000)); bFrame = walkFrame(tc, 160); }
  else if (tc >= 10000 && tc < 11600) { bx = 206; bLift = Math.floor(tc / 260) % 2; }
  else if (tc >= 11600) { bx = lerp(206, doorX, seg(tc, 11600, 12400)); bFace = 'right'; bFrame = walkFrame(tc, 150); }
  else if (tc >= 7000 && tc < 8800) bx = BOSS_WAIT;

  // ---- 소품 (뒷줄) ----
  const pcState = tc < 3600 ? 'err' : tc < 4800 ? 'type' : tc < 10200 ? 'broken' : tc < 11000 ? 'fix' : 'ok';
  drawPc(c, PC_X, GROUND_B, pcState, t, tc - 3600);
  drawDoor(c, DOOR_X, GROUND_B);
  sign(c, PC_X + 32, 122, '고칠래?', 'blue', t);
  sign(c, DOOR_X + 32, 122, '나갈래?', 'red', t);

  // ---- 뒷줄: 부하, 고객 ----
  const panic = tc >= 5200 && tc < 7600;
  const cheer = tc >= 11000 && tc < 12400;
  const subLift = cheer ? Math.abs(Math.sin(seg(tc, 11000, 12400) * PI * 4)) * 14 : (Math.floor(t / 500) % 2 ? 1 : 0);
  drawActor(c, cast.sub, { x: 196 + (panic ? (Math.floor(t / 50) % 2 ? 1 : -1) : 0), ground: GROUND_B, scale: 2, facing: 'down', frame: 0, lift: subLift });
  if (panic) { sweat(c, 196 + 20, headTop(GROUND_B, 2) + 8, t); fillR(c, 196 - 22, headTop(GROUND_B, 2) + 6, 2, 5, '#ff6b6b'); fillR(c, 196 - 22, headTop(GROUND_B, 2) + 12, 2, 2, '#ff6b6b'); }
  const jolt = tc >= 4800 && tc < 5000 ? 8 : cheer ? Math.abs(Math.sin(seg(tc, 11000, 12400) * PI * 3)) * 6 : 0;
  drawActor(c, cast.client, { x: 238, ground: GROUND_B, scale: 2, facing: 'down', frame: 0, lift: jolt });

  // ---- 앞줄: 상사 → 주인공 (발 위치가 같아 그리는 순서가 곧 앞뒤) ----
  if (bossOn) drawActor(c, cast.boss, { x: bx, ground: GROUND_F, scale: 3, facing: bFace, frame: bFrame, lift: bLift });
  drawActor(c, cast.hero, { x: hx, ground: GROUND_F, scale: 3, facing: hFace, frame: hFrame, lift: hLift, rot: hRot });

  // ---- 효과 ----
  const hTop = headTop(GROUND_F, 3, hLift);
  if (thought) bubble(c, hx, hTop - 6, 30, 26, (x, y) => { smooth(c); c.drawImage(tileCanvas(thought === 'pc' ? 'pc' : 'door'), x + 7, y + 5, 16, 16); fillR(c, x + 13, y + 1, 4, 1, '#ff8a3d'); });
  if (tc >= 3600 && tc < 4800) for (let i = 0; i < 3; i++) glint(c, hx - 30 + ((t / 50 + i * 17) % 30), hTop + 34 + ((i * 13 + t / 60) % 20), 1, '#ffe27a'); // 키보드 불꽃
  if (tc >= 4800 && tc < 5400) burst(c, PC_X + 32, GROUND_B - 40, seg(tc, 4800, 5400));
  const doorPuff = tc >= 5200 && tc < 5800 ? seg(tc, 5200, 5800) : tc >= 12400 && tc < 13000 ? seg(tc, 12400, 13000) : -1;
  if (doorPuff >= 0) for (let i = 0; i < 6; i++) { // 문 앞에서 뿅 하는 연기
    c.globalAlpha = 1 - doorPuff;
    puff(c, doorX + Math.cos(i * 1.05) * (8 + doorPuff * 34), GROUND_F - 40 + Math.sin(i * 1.05) * (6 + doorPuff * 26), 6 + Math.round(doorPuff * 6), '#ffffff');
    c.globalAlpha = 1;
  }
  if (tc >= 5400 && tc < 6800) stars(c, hx + 36, GROUND_F - 62, t, 16);
  if (tc >= 5300 && tc < 7000) bubble(c, bx, headTop(GROUND_F, 3) - 6, 24, 19, (x, y) => drawLabel(c, '!!', x + 7, y + 4, '#d6182f', 11), '#fff1f1');
  if (tc >= 7400 && tc < 7700) { burst(c, hx + 40, GROUND_F - 52, seg(tc, 7400, 7700) * 0.5); drawLabel(c, '퍽!', hx + 30, GROUND_F - 92, '#ffffff', 14); }
  if (tc >= 7500 && tc < 8300) speech(c, bx, headTop(GROUND_F, 3) - 6, '어딜!');
  if (tc >= 8300 && tc < 9700) speech(c, bx, headTop(GROUND_F, 3) - 6, '고쳐!', '#1a3f8c');
  if (tc >= 7900 && tc < 10200) { sweat(c, hx + 22, hTop + 14, t); sweat(c, hx - 24, hTop + 18, t + 270); }
  if (tc >= 11000 && tc < 12200) speech(c, bx, headTop(GROUND_F, 3) - 6, '좋아!', '#1d8a4a');
  if (tc >= 11600 && tc < 13000) confetti(c, HERO_PC, GROUND_F - 70, tc - 11600);
  if (tc >= 11000 && tc < 11600) confetti(c, PC_X + 32, GROUND_B - 50, tc - 11000);
  if (tc < 2200 && thought) drawLabel(c, '?', hx + 20, hTop - 22, '#ffffff', 14);
}

// ---------------------------------------------------------------- 로고
interface Glyphs { under: HTMLCanvasElement[]; over: HTMLCanvasElement[]; adv: number[]; pad: number }
const glyphCache = new Map<string, Glyphs>();
const PAD = 4;

function buildGlyphs(text: string, size: FontSize, top: string, bot: string, ring: string): Glyphs {
  const key = `${text}|${size}|${top}|${bot}|${ring}`;
  const hit = glyphCache.get(key);
  if (hit) return hit;
  const under: HTMLCanvasElement[] = [], over: HTMLCanvasElement[] = [], adv: number[] = [];
  const dark = shade(bot, -0.45);
  for (const ch of text) {
    const gw = labelWidth(ch, size), gh = size + 3;
    const w = gw + PAD * 2, h = gh + PAD * 2;
    adv.push(gw);
    const tmp = makeCanvas(w, h);
    drawLabel(tmp.getContext('2d')!, ch, PAD, PAD, '#000000', size);
    const data = tmp.getContext('2d')!.getImageData(0, 0, w, h).data;
    const on: [number, number][] = [];
    let y0 = h, y1 = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3] > 0) { on.push([x, y]); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const u = makeCanvas(w, h), o = makeCanvas(w, h);
    const uc = u.getContext('2d')!, oc = o.getContext('2d')!;
    const stampR = (cx: Ctx, r: number, col: string, dy: number): void => {
      cx.fillStyle = col;
      for (const [x, y] of on) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (i * i + j * j <= r * r + 1 && y + j + dy >= 0 && y + j + dy < h) cx.fillRect(x + i, y + j + dy, 1, 1);
    };
    stampR(uc, 3, '#06102e', 2); // 그림자
    stampR(uc, 3, '#0a1d4f', 0); // 바깥 남색 테두리
    stampR(uc, 2, ring, 0); // 흰 테두리
    stampR(uc, 1, dark, 0); // 안쪽 진한 테두리
    const span = Math.max(1, y1 - y0);
    for (const [x, y] of on) {
      const f = (y - y0) / span;
      oc.fillStyle = f < 0.08 ? '#ffffff' : f < 0.4 ? top : f < 0.7 ? mixHex(top, bot, 0.5) : bot;
      oc.fillRect(x, y, 1, 1);
    }
    under.push(u); over.push(o);
  }
  const g = { under, over, adv, pad: PAD };
  glyphCache.set(key, g);
  return g;
}

/** 한 줄짜리 외곽선 글자 폭(1배 기준, 글자 사이 gap 포함) */
function glyphRunWidth(g: Glyphs, gap: number): number { return g.adv.reduce((a, b) => a + b + gap, -gap); }

/** 외곽선 글자를 scale배로 그린다. wave가 있으면 글자마다 위아래로 통통 튄다. */
function drawOutlined(c: Ctx, parts: Glyphs[], gaps: number[], cx: number, y: number, scale: number, t: number, wave: boolean): void {
  const widths = parts.map((g, i) => glyphRunWidth(g, gaps[i]));
  const total = widths.reduce((a, b) => a + b, 0) + (parts.length - 1) * 10;
  let x = cx - (total * scale) / 2;
  smooth(c);
  const idx = { n: 0 };
  const placements: { g: Glyphs; i: number; gx: number; gy: number }[] = [];
  parts.forEach((g, pi) => {
    g.adv.forEach((a, i) => {
      const bounce = wave ? Math.round(Math.sin(t / 230 - idx.n * 0.62) * 1.5) * scale : 0;
      placements.push({ g, i, gx: x - g.pad * scale, gy: y - g.pad * scale + bounce });
      x += (a + gaps[pi]) * scale; idx.n++;
    });
    x += 10 * scale - gaps[pi] * scale;
  });
  for (const p of placements) c.drawImage(p.g.under[p.i], p.gx, p.gy, p.g.under[p.i].width * scale, p.g.under[p.i].height * scale);
  for (const p of placements) c.drawImage(p.g.over[p.i], p.gx, p.gy, p.g.over[p.i].width * scale, p.g.over[p.i].height * scale);
}

export function drawLogo(c: Ctx, t: number): void {
  const fix = buildGlyphs('고칠래?', 14, '#fff08a', '#ffa21f', '#ffffff');
  const out = buildGlyphs('나갈래?', 14, '#ffd0d6', '#ff4f6a', '#ffffff');
  drawOutlined(c, [fix, out], [3, 3], W / 2, 12, 3, t, true);
  // 리본
  const text = 'FIX OR OUT', w = labelWidth(text, 9) + 30, x = Math.round(W / 2 - w / 2), y = 66;
  fillR(c, x - 8, y + 3, 10, 12, '#0a1d4f'); fillR(c, x + w - 2, y + 3, 10, 12, '#0a1d4f'); // 리본 꼬리
  fillR(c, x - 7, y + 4, 8, 10, '#2f6fd6'); fillR(c, x + w - 1, y + 4, 8, 10, '#2f6fd6');
  fillR(c, x, y, w, 16, '#0a1d4f'); fillR(c, x + 1, y + 1, w - 2, 14, '#bfe3ff'); fillR(c, x + 2, y + 2, w - 4, 12, '#2f6fd6'); fillR(c, x + 2, y + 8, w - 4, 6, '#1f55b5');
  drawLabel(c, text, x + 15, y + 4, '#ffffff', 9);
  // 지나가는 반짝임
  const k = Math.floor(t / 600) % 8, ph = (t % 600) / 600;
  const gx = [92, 150, 214, 262, 318, 372, 410, 130][k], gy = [22, 52, 18, 50, 26, 54, 20, 36][k];
  if (ph < 0.7) glint(c, gx, gy, ph < 0.35 ? 2 + Math.round(ph * 8) : 5 - Math.round((ph - 0.35) * 8), '#ffffff');
}

/** 제목 한 줄을 외곽선 글자로 (명예의 전당 등 하위 화면 제목) */
export function drawTitleText(c: Ctx, text: string, cx: number, y: number, scale = 2, colors: readonly [top: string, bottom: string] = ['#fff08a', '#ffa21f'], t = 0): void {
  drawOutlined(c, [buildGlyphs(text, 14, colors[0], colors[1], '#ffffff')], [2], cx, y, scale, t, t !== 0);
}

// ---------------------------------------------------------------- 블루 테두리 패널
const GOLD = ['#fff3b0', '#ffd24d', '#b8791b'];

/** 테두리 색 한 벌. 기본은 파랑이고, 근무 화면은 사무실 테마마다 다른 색을 쓴다. */
export interface FramePalette { out: string; hi: string; mid: string; dark: string; line: string; fill: string; band: string; top: string; rivet: string }
export const BLUE_FRAME: FramePalette = { out: '#06102e', hi: '#c9e8ff', mid: '#4a95f0', dark: '#1a3f8c', line: '#0a1d4f', fill: '#173f8f', band: '#1b4a9e', top: '#4d93f0', rivet: '#e8f4ff' };
const FRAMES: Record<string, FramePalette> = {
  default: BLUE_FRAME,
  sunset: { out: '#2e1206', hi: '#ffe6bf', mid: '#f0963f', dark: '#9a4f1c', line: '#4a200a', fill: '#6b2f12', band: '#7a3a18', top: '#f0963f', rivet: '#fff3dc' },
  magic: { out: '#160a33', hi: '#e9dcff', mid: '#a176f0', dark: '#52308f', line: '#25104f', fill: '#33196b', band: '#3d2080', top: '#a176f0', rivet: '#f3eaff' },
  christmas: { out: '#2a0a10', hi: '#ffe4e4', mid: '#dc4b55', dark: '#1f6b3c', line: '#3a0f16', fill: '#4f1820', band: '#5c1d27', top: '#dc4b55', rivet: '#e6ffe9' },
};
export const framePalette = (themeId?: string): FramePalette => FRAMES[themeId ?? 'default'] ?? BLUE_FRAME;

function stud(c: Ctx, cx: number, cy: number, line = '#0a1d4f'): void {
  fillR(c, cx - 2, cy - 3, 5, 7, line); fillR(c, cx - 3, cy - 2, 7, 5, line);
  fillR(c, cx - 1, cy - 2, 3, 5, GOLD[1]); fillR(c, cx - 2, cy - 1, 5, 3, GOLD[1]);
  fillR(c, cx - 1, cy - 2, 1, 1, GOLD[0]); fillR(c, cx, cy - 1, 1, 1, GOLD[0]); fillR(c, cx + 1, cy + 1, 1, 2, GOLD[2]); fillR(c, cx - 1, cy + 2, 2, 1, GOLD[2]);
}

/** 푸른 이중 테두리 패널. 모서리마다 금 장식. solid=false면 테두리만 그린다(화면 전체 액자용). */
export function drawPanel(c: Ctx, x: number, y: number, w: number, h: number, opts: { solid?: boolean; border?: number; studs?: boolean; pal?: FramePalette } = {}): void {
  const { solid = true, border = 4, studs = true, pal = BLUE_FRAME } = opts;
  const chop = (ix: number, col: string): void => { // 모서리 한 칸을 깎은 사각형 테두리 한 겹
    fillR(c, x + ix + 1, y + ix, w - ix * 2 - 2, 1, col); fillR(c, x + ix + 1, y + h - ix - 1, w - ix * 2 - 2, 1, col);
    fillR(c, x + ix, y + ix + 1, 1, h - ix * 2 - 2, col); fillR(c, x + w - ix - 1, y + ix + 1, 1, h - ix * 2 - 2, col);
  };
  const band = (ix0: number, n: number, col: string): void => { for (let i = 0; i < n; i++) chop(ix0 + i, col); };
  if (solid) {
    fillR(c, x + 1, y + 1, w - 2, h - 2, pal.fill);
    for (let yy = y + border + 1; yy < y + h - border - 1; yy += 4) fillR(c, x + border + 1, yy, w - border * 2 - 2, 2, pal.band); // 은은한 가로 띠
    fillR(c, x + border + 1, y + border + 1, w - border * 2 - 2, 1, pal.top);
  }
  chop(0, pal.out);
  band(1, 1, pal.hi);
  band(2, border - 3 > 0 ? border - 3 : 1, pal.mid);
  band(border - 1, 1, pal.dark);
  chop(border, pal.line);
  if (studs) { const l = pal.line; stud(c, x + 3, y + 3, l); stud(c, x + w - 4, y + 3, l); stud(c, x + 3, y + h - 4, l); stud(c, x + w - 4, y + h - 4, l); }
}

/** 화면 전체 액자 (맨 위에 덮는다) */
export function drawScreenFrame(c: Ctx, pal: FramePalette = BLUE_FRAME): void {
  drawPanel(c, 0, 0, W, H, { solid: false, border: 4, pal });
  for (let x = 24; x < W - 12; x += 24) { fillR(c, x, 2, 2, 1, pal.rivet); fillR(c, x, H - 3, 2, 1, pal.rivet); } // 리벳
  for (let y = 24; y < H - 12; y += 24) { fillR(c, 2, y, 1, 2, pal.rivet); fillR(c, W - 3, y, 1, 2, pal.rivet); }
}

// ---------------------------------------------------------------- 메뉴
export interface MenuItem { label: string; dim?: boolean; accent?: boolean }
export const MENU_BOX = { x: 318, y: 92, w: 150 };
export const menuHeight = (n: number): number => 18 + n * 26;

export function drawMenu(c: Ctx, items: MenuItem[], row: number, t: number): void {
  const { x, y, w } = MENU_BOX;
  drawPanel(c, x, y, w, menuHeight(items.length));
  items.forEach((it, i) => {
    const ry = y + 9 + i * 26, sel = i === row;
    if (sel) {
      const pulse = Math.floor(t / 320) % 2 === 0;
      const rx = x + 9, rw = w - 18;
      fillR(c, rx + 1, ry, rw - 2, 22, '#0a1d4f'); fillR(c, rx, ry + 1, rw, 20, '#0a1d4f');
      fillR(c, rx + 1, ry + 1, rw - 2, 20, pulse ? '#4aa0ff' : '#3d90f5'); fillR(c, rx + 1, ry + 12, rw - 2, 9, pulse ? '#2f7be8' : '#2a70da');
      fillR(c, rx + 2, ry + 1, rw - 4, 1, '#d4eeff');
      const bob = Math.floor(t / 250) % 2;
      for (let k = 0; k < 4; k++) fillR(c, rx + 5 + k + bob, ry + 11 - (3 - k), 1, 2 * (3 - k) + 1, '#ffd84d'); // 노란 삼각 커서
    } else if (it.accent) fillR(c, x + 9, ry, w - 18, 22, '#12306e');
    drawLabel(c, it.label, x + 22, ry + 5, it.dim ? '#7396c9' : sel ? '#ffffff' : it.accent ? '#9fd0ff' : '#d6ebff', 11);
  });
}

// ---------------------------------------------------------------- 블록 버튼
export type ButtonTone = 'blue' | 'red';
const BUTTON_TONES: Record<ButtonTone, { edge: string; hi: { off: string; on: string }; top: { off: string; on: string }; bot: { off: string; on: string } }> = {
  blue: { edge: '#0a1d4f', hi: { off: '#6fa8f0', on: '#d4eeff' }, top: { off: '#1f55b5', on: '#4aa0ff' }, bot: { off: '#173f8f', on: '#2f7be8' } },
  red: { edge: '#3a0a14', hi: { off: '#f08a98', on: '#ffd2d8' }, top: { off: '#b3283c', on: '#ff5c72' }, bot: { off: '#86192b', on: '#d93249' } },
};
/** 모서리를 깎은 블록 버튼. 선택되면 밝아지고 왼쪽에 노란 삼각 커서가 깜빡인다. 글씨는 호출한 쪽에서 얹는다. */
export function drawButton(c: Ctx, x: number, y: number, w: number, h: number, tone: ButtonTone, selected: boolean, t = 0): void {
  const k = BUTTON_TONES[tone], st = selected ? 'on' : 'off';
  fillR(c, x + 1, y, w - 2, h, k.edge); fillR(c, x, y + 1, w, h - 2, k.edge);
  fillR(c, x + 1, y + 1, w - 2, h - 2, k.top[st]); fillR(c, x + 1, y + Math.floor(h / 2), w - 2, Math.ceil(h / 2) - 1, k.bot[st]);
  fillR(c, x + 2, y + 1, w - 4, 1, k.hi[st]);
  if (selected) {
    const bob = Math.floor(t / 250) % 2;
    for (let i = 0; i < 4; i++) fillR(c, x + 6 + i + bob, y + Math.floor(h / 2) - (3 - i), 1, 2 * (3 - i) + 1, '#ffd84d');
  }
}

// ---------------------------------------------------------------- 한 화면으로 합치기
/** 하위 화면 배경(하늘만). 명예의 전당 같은 화면에서 쓴다. */
export function drawSkyOnly(c: Ctx, t: number): void {
  drawSky(c, t);
  c.fillStyle = '#1d4fae'; c.fillRect(0, FLOOR_Y, W, H - FLOOR_Y);
  fillR(c, 0, FLOOR_Y, W, H - FLOOR_Y, '#173f8f');
}

/** 타이틀 한 장면 (하늘 + 구름 + 바닥 + 코믹 컷 + 로고). 메뉴와 테두리는 따로 얹는다. */
export function drawTitleScene(c: Ctx, t: number, cast: Cast = defaultCast()): void {
  drawSky(c, t);
  const drift = (sp: number, off: number): number => ((off + t * sp) % (W + 160)) - 80;
  drawCloud(c, drift(0.012, 40), 96, 1);
  drawCloud(c, drift(0.008, 300), 140, 1);
  drawCloud(c, drift(0.016, 180), 60, 1);
  for (let i = 0; i < 14; i++) { // 하늘의 반짝이
    const on = Math.floor(t / 400 + i * 3) % 5 === 0;
    if (on) glint(c, 20 + ((i * 97) % 440), 10 + ((i * 53) % 150), 1, '#ffffff');
  }
  drawFloor(c);
  drawStage(c, t, cast);
  drawLogo(c, t);
}

/** 화면 맨 아래 안내 줄 (바닥 위에 어두운 띠를 깔고 글씨를 얹는다) */
export function drawBottomBar(c: Ctx, left: string, right = '', rightColor = '#9fd0ff'): void {
  c.fillStyle = 'rgba(6,16,46,0.78)'; c.fillRect(6, 249, W - 12, 15);
  drawLabel(c, left, 12, 252, '#bfe3ff', 9);
  if (right) drawLabel(c, right, W - 12 - labelWidth(right, 9), 252, rightColor, 9);
}

/** 타이틀 전체 화면: 장면 + 로고 + 메뉴 + 안내 줄 + 액자 */
export function drawTitleScreen(c: Ctx, t: number, o: { items: MenuItem[]; row: number; cast?: Cast; hint?: string; status?: string; statusColor?: string }): void {
  drawTitleScene(c, t, o.cast);
  drawMenu(c, o.items, o.row, t);
  drawBottomBar(c, o.hint ?? '위/아래: 선택     Space: 확인', o.status, o.statusColor);
  drawScreenFrame(c);
}

/** 근무 화면 HUD 글씨 뒤에 까는 작은 플레이트 (LabelText 배경). 글씨는 위에 따로 그린다. */
export function drawHudPlate(c: Ctx, w: number, h: number, pal: FramePalette = BLUE_FRAME): void {
  fillR(c, 0, 0, w, h, pal.out);
  fillR(c, 1, 1, w - 2, h - 2, pal.mid);
  fillR(c, 2, 2, w - 4, h - 4, pal.fill);
  fillR(c, 2, 2, w - 4, 1, pal.top);
  c.clearRect(0, 0, 1, 1); c.clearRect(w - 1, 0, 1, 1); c.clearRect(0, h - 1, 1, 1); c.clearRect(w - 1, h - 1, 1, 1); // 네 귀퉁이를 깎는다
  fillR(c, 1, 1, 1, 1, GOLD[1]); fillR(c, w - 2, 1, 1, 1, GOLD[1]); fillR(c, 1, h - 2, 1, 1, GOLD[1]); fillR(c, w - 2, h - 2, 1, 1, GOLD[1]);
}
