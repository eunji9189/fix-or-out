/**
 * 도트 아트 생성기 (M8, 시안 A "파스텔 SD" 확정).
 * 이미지 파일 대신 코드로 픽셀을 찍는다. 캐릭터 24x32 (4방향 x 걷기 3프레임, 머리는 HairArt.ts), 타일 16x16.
 * 외곽선은 부위 색을 진하게 한 같은 계열 색으로 자동 생성한다 (검정 외곽선 대신 부드러운 느낌).
 * 시안 원본: tools/art-concepts/
 */
import type { Facing, TileName } from '../config/assets';
import { CHAR_H, CHAR_W } from '../config/constants';
import { BASE_HAIRS, HAIRS, coveredHairId, isBaseHair, type HairPal } from './HairArt';
import { costumeById, type CostumeCtx } from './CostumeArt';

export { Px, shade } from './Px';
import { Px, shade } from './Px';

export const toHex = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;

const softOutline = (c: string): string => shade(c, -0.55);

// ---------------- 팔레트 (파스텔 오피스) ----------------
export const PAL = {
  floor: '#e4e6eb', floorLine: '#cdd0d8', floorHi: '#f1f2f5', // 밝은 회색 사무실 타일
  wallFace: '#fff4e0', wallTrim: '#c9b1e8', wallBase: '#a98bd6', wallTop: '#8e79b8', window: '#bfe8ff',
  desk: '#eebd8a', deskEdge: '#c98f5a', deskLeg: '#a8703f',
  mon: '#6b7aa6', screen: '#9fdcff', screenHi: '#e3f6ff',
  build: '#ffb070', buildDark: '#e07a32', led: '#7ee08a',
  car: '#c6d3e6', carDark: '#8b9bb8', glass: '#aee3ff', headlight: '#fff6a8',
  inbox: '#ffd56b', paper: '#ffffff', ink: '#c7cfdd', coffee: '#9a6650', coffeeDark: '#6e4535', red: '#ff6b6b',
  sub: '#cde8a8', subDark: '#98c26c', boss: '#b9774a', bossDark: '#86502b', gold: '#ffd56b',
  door: '#9fd8c9', doorDark: '#5fae9b', garage: '#a9aeb8', garageSpeck: '#979ca7', // 차고지는 더 진한 콘크리트
  plant: '#7cc66d', pot: '#d98b6a', cover: '#b7b3c4', coverDark: '#8f8aa3',
  eye: '#3b2a33', blush: '#f7a8a8', mouth: '#e0727c', shadow: 'rgba(35,29,26,0.35)',
};

// ---------------- 캐릭터 (24x32, 회색 도시 사무실 배경 톤) ----------------
// 머리가 큰 SD 비율: 머리 y1~17, 몸 y18~30. 머리카락 격자는 HairArt.ts.
// 마지막에 색 보정(grade)으로 채도를 낮추고 명암을 키운 뒤, 거의 검정인 갈색(#231d1a) 쪽 외곽선을 두른다.

export interface CharLook {
  skin: string; hairId: string;
  shirt: string; accent: string; pants: string; shoes: string;
  badge?: boolean; collar?: boolean; tie?: boolean; visitor?: boolean; hood?: boolean; check?: boolean;
  glasses?: string; watch?: string;
  lapels?: boolean; crease?: string; shoeTrim?: string; brooch?: string;
  vest?: string; clipboard?: boolean;
  iris?: string; // 눈동자 색 (없으면 갈색)
  gender?: 'M' | 'F'; // 플레이어만 (코스튬 남녀 차이)
  costume?: string; // 뽑기 코스튬 id (CostumeArt)
  ownHair?: boolean; // 코스튬을 입어도 전용 머리 대신 내 머리
}

type LookKey = 'playerM' | 'playerF' | 'boss' | 'sub' | 'client' | 'dispatcher';
export const LOOKS: Record<LookKey, CharLook> = {
  dispatcher: { iris: '#8a5a2a', skin: '#e8b48f', hairId: 'npc_dispatcher', shirt: '#6f7d99', accent: '#e08a3a', pants: '#475066', shoes: '#2a2a33', vest: '#ffd84d', clipboard: true },
  playerM: { gender: 'M', iris: '#4f6fa0', skin: '#ffdcc2', hairId: BASE_HAIRS.M[0], shirt: '#6f8fb8', accent: '#c8913a', pants: '#3a404a', shoes: '#2a2a33', badge: true },
  playerF: { gender: 'F', iris: '#7a5aa0', skin: '#ffdcc2', hairId: BASE_HAIRS.F[0], shirt: '#d9a0a8', accent: '#c8913a', pants: '#4a4652', shoes: '#3a2a35', badge: true },
  boss: { iris: '#6b5a4a', skin: '#f5cfae', hairId: 'npc_boss', shirt: '#4b4f66', accent: '#c0392b', pants: '#33364a', shoes: '#1f1f26', glasses: '#3a3440', collar: true, tie: true },
  sub: { iris: '#3f7a52', skin: '#ffdcc2', hairId: 'npc_sub', shirt: '#7eb48a', accent: '#2f6a4a', pants: '#475066', shoes: '#2a2a33', badge: true },
  client: { iris: '#7a4fa0', skin: '#f5cfae', hairId: 'npc_client', shirt: '#8f78b8', accent: '#ffffff', pants: '#3b3350', shoes: '#26202e', visitor: true, collar: true, lapels: true, clipboard: true },
};

/** 플레이어 기본 외형 (고른 기본 머리 반영, 성별에 안 맞는 머리면 성별 기본값) */
export function playerLook(gender: 'M' | 'F', baseHair?: string): CharLook {
  const base = gender === 'F' ? LOOKS.playerF : LOOKS.playerM;
  return isBaseHair(gender, baseHair) ? { ...base, hairId: baseHair } : base;
}

const OY = 1; // 머리 윗줄 외곽선 자리를 남긴다
const INK = '#231d1a';

function hslOf(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16), r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
function fromHsl(h: number, s: number, l: number): string {
  h = ((h % 360) + 360) % 360; s = Math.max(0, Math.min(1, s)); l = Math.max(0, Math.min(1, l));
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return '#' + [r, g, b].map((v) => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('');
}
export function mixHex(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  return '#' + [16, 8, 0].map((sh) => Math.round(((pa >> sh) & 255) * (1 - t) + ((pb >> sh) & 255) * t).toString(16).padStart(2, '0')).join('');
}
const gradeCache = new Map<string, string>();
/** 배경 톤 보정: 채도를 낮추고 어두운 쪽은 더 깊게, 밝은 쪽은 크림색(#e8d7c5) 쪽으로 */
function grade(c: string): string {
  let g = gradeCache.get(c);
  if (!g) {
    const [h, sat, l] = hslOf(c);
    const l2 = l < 0.5 ? l * 0.82 : 0.41 + (l - 0.5);
    const base = fromHsl(h, sat * 0.68, l2);
    g = l > 0.6 ? mixHex(base, '#e8d7c5', 0.12) : mixHex(base, '#3a404a', 0.06);
    gradeCache.set(c, g);
  }
  return g;
}
const inkOutline = (c: string): string => mixHex(shade(c, -0.6), INK, 0.75);

/** 머리색 4단계: 밝기만 올리면 진한 머리 광택이 회색이 되므로 채도와 색상도 같이 돌린다 */
const toneCache = new Map<string, Record<'d' | 'm' | 'l' | 'h', string>>();
function tones(base: string): Record<'d' | 'm' | 'l' | 'h', string> {
  let t = toneCache.get(base);
  if (!t) {
    const [h, s, l] = hslOf(base);
    t = { d: fromHsl(h - 10, s - 0.05, l * 0.64), m: base, l: fromHsl(h + 6, s + 0.08, l + (1 - l) * 0.3), h: fromHsl(h + 12, s + 0.1, l + (1 - l) * 0.62) };
    toneCache.set(base, t);
  }
  return t;
}
const FIXED: Record<string, string> = {
  r: '#ff6f9a', R: '#c23a68', g: '#ffd45c', w: '#fff6fb', y: '#fff19a', e: '#7fe3ff', k: '#2c2433', p: '#ffb3d1', v: '#b48cff',
};
function hairColor(ch: string, x: number, y: number, pal: HairPal, skin: string): string | null {
  if (pal.acc?.[ch]) return pal.acc[ch];
  const lc = ch.toLowerCase();
  if (lc === 's') return skin;
  // 끝 그라데이션: 경계 두 줄은 체크무늬로 섞는다
  const tipped = !!pal.tip && (y >= pal.tip.from || (y >= pal.tip.from - 2 && (x + y) % 2 === 0));
  const main = tones(tipped && pal.tip ? pal.tip.base : pal.base);
  const alt = tones(pal.alt ?? pal.base);
  switch (lc) {
    case 'd': case 'm': case 'l': case 'h': return main[lc];
    case 'c': return alt.d;
    case 'a': return alt.m;
    case 'b': return alt.l;
    case 'q': { // 뽀글 질감: 4x4 동그란 컬이 엇갈려 반복
      const ox = (x + (Math.floor(y / 4) % 2) * 2) % 4;
      return main[(['mllm', 'lhmd', 'mmdd', 'dmdm'][y % 4][ox]) as 'd' | 'm' | 'l' | 'h'];
    }
  }
  if (ch === 'W') { // 물결 질감: 세로 가닥이 사인 곡선으로 흔들린다
    const k = (((x + Math.round(1.4 * Math.sin(y / 2.1 + x * 0.3))) % 4) + 4) % 4;
    return main[(['l', 'm', 'm', 'd'] as const)[k]];
  }
  if (ch === 'R') return FIXED.R;
  return FIXED[lc] ?? null;
}

type Keep = (x: number, y: number) => boolean;
/** 격자를 찍는다. mirror면 좌우 반전, keep이 false인 칸은 건너뛴다. */
function stamp(px: Px, grid: string[] | undefined, pal: HairPal, skin: string, dy: number, mirror = false, keep?: Keep): void {
  if (!grid) return;
  grid.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.' || ch === ' ') continue;
      const gx = mirror ? CHAR_W - 1 - x : x;
      if (keep && !keep(gx, y)) continue;
      const c = hairColor(ch, x, y, pal, skin);
      if (c) px.set(gx, y + dy, c);
    }
  });
}
function stampBoth(px: Px, grid: string[] | undefined, pal: HairPal, skin: string, dy: number, mirror: boolean, keep?: Keep): void {
  stamp(px, grid, pal, skin, dy, mirror, keep);
  stamp(px, grid, pal, skin, dy, !mirror, keep);
}

/** 정면 눈 하나 (3x4). 속눈썹 / 하이라이트+동공 / 홍채 / 밝은 홍채. 빛은 왼쪽 위에서 온다. */
function drawEyeFront(px: Px, x: number, y: number, iris: string): void {
  const pupil = shade(iris, -0.55), light = shade(iris, 0.5);
  px.rect(x, y, 3, 1, PAL.eye);
  px.set(x, y + 1, '#ffffff').set(x + 1, y + 1, pupil).set(x + 2, y + 1, pupil);
  px.set(x, y + 2, iris).set(x + 1, y + 2, pupil).set(x + 2, y + 2, iris);
  px.rect(x, y + 3, 3, 1, light).set(x + 2, y + 3, '#ffffff');
}

// 왼쪽 옆머리는 관자놀이를 덮고 귀 아래로 짧게 내려온다.
const SIDE_HAIR = [
  '', '', '', '', '', '', '',
  '............mmmmmmm',
  '...........dmmlmmmm',
  '...........dmmlmmmmd',
  '...........dmlmmmmmd',
  '............dmmmmmdd',
  '............dmmmmdd',
  '.............dmmdd',
  '..............ddd',
  '...............d',
];

/** 캐릭터 한 프레임. right는 left를 좌우반전한다. frame 0=서 있기, 1/2=걷기. 뽑기 코스튬이면 몸 위에 코스튬 레이어를 얹는다. */
export function drawChar(look: CharLook, facing: Facing, frame: number): Px {
  const def = costumeById(look.costume);
  if (!def) return drawBody(look, facing, frame);
  const flip = facing === 'right';
  const f = flip ? 'left' : facing;
  const g = look.gender ?? 'M';
  const hairId = !look.ownHair ? def.hair[g] : def.cover ? coveredHairId(look.hairId, def.cover) : look.hairId;
  const worn: CharLook = {
    ...look, hairId, costume: undefined, badge: false, collar: false, tie: false, lapels: false, check: false, hood: false, crease: undefined, shoeTrim: undefined,
    ...def.look, ...(g === 'M' ? def.lookM : {}),
  };
  const body = drawBody(worn, f, frame);
  const o = OY + (frame === 0 ? 0 : 1);
  const ctx = (px: Px): CostumeCtx => ({ px, f, frame, o, ty: 17 + o, lUp: frame === 1 ? 1 : 0, rUp: frame === 2 ? 1 : 0, g, skin: worn.skin });
  const under = new Px(CHAR_W, CHAR_H), over = new Px(CHAR_W, CHAR_H);
  def.under?.(ctx(under));
  def.over?.(ctx(over));
  const out = new Px(CHAR_W, CHAR_H);
  const fresh = new Set<number>();
  for (let i = 0; i < out.d.length; i++) {
    out.d[i] = body.d[i];
    const u = under.d[i], v = over.d[i];
    if (!body.d[i] && u) { out.d[i] = grade(u); fresh.add(i); }
    if (v) { out.d[i] = grade(v); fresh.add(i); }
  }
  // 코스튬으로 새로 생긴 칸 바깥에만 외곽선 (기본 몸 외곽선은 그대로)
  const add: [number, string][] = [];
  for (let y = 0; y < CHAR_H; y++) for (let x = 0; x < CHAR_W; x++) {
    if (out.get(x, y)) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= CHAR_W || ny >= CHAR_H || !fresh.has(ny * CHAR_W + nx)) continue;
      add.push([y * CHAR_W + x, inkOutline(out.get(nx, ny)!)]);
      break;
    }
  }
  for (const [i, c] of add) out.d[i] = c;
  return flip ? out.mirror() : out;
}

function drawBody(look: CharLook, facing: Facing, frame: number): Px {
  const flip = facing === 'right';
  const f = flip ? 'left' : facing;
  const px = new Px(CHAR_W, CHAR_H);
  const hair = HAIRS[look.hairId] ?? HAIRS[BASE_HAIRS.M[0]];
  const pal = hair.pal;
  const bob = frame === 0 ? 0 : 1;
  const o = OY + bob; // 상체(머리+몸통) 기준 y
  const shirtD = shade(look.shirt, -0.18), skinD = shade(look.skin, -0.12);
  const iris = look.iris ?? '#7a4a2a';
  const legTop = 26 + OY; // 다리 시작 (몸통 아래)
  const shoeY = 29 + OY;
  const shoe = (x: number, y: number, w: number, color = look.shoes): void => {
    px.rect(x, y, w, 1, color).set(x + (f === 'left' ? 0 : 1), y, shade(color, 0.3));
    if (look.shoeTrim && f !== 'up') px.set(x + 1, y, look.shoeTrim);
  };

  // ---- 뒤 머리 (정면·옆): 몸 뒤로 내려오는 긴 머리 ----
  const sideKeep: Keep = (x) => x >= 10; // 옆모습: 얼굴 쪽(왼쪽)으로 넘어오는 머리는 버린다
  if (f === 'down') { stamp(px, hair.back, pal, look.skin, o); stampBoth(px, hair.backSym, pal, look.skin, o, false); }
  if (f === 'left') { stamp(px, hair.back, pal, look.skin, o, false, sideKeep); stampBoth(px, hair.backSym, pal, look.skin, o, false, sideKeep); }

  // ---- 다리와 신발 ----
  const legLen = shoeY - legTop;
  if (f === 'down' || f === 'up') {
    const lUp = frame === 1 ? 1 : 0, rUp = frame === 2 ? 1 : 0;
    px.rect(8, legTop, 3, legLen - lUp, look.pants).rect(13, legTop, 3, legLen - rUp, look.pants);
    if (look.crease && f === 'down') px.rect(9, legTop, 1, legLen - lUp - 1, look.crease).rect(14, legTop, 1, legLen - rUp - 1, look.crease);
    else if (f === 'down') px.rect(9, legTop, 1, legLen - lUp - 1, shade(look.pants, 0.12)).rect(14, legTop, 1, legLen - rUp - 1, shade(look.pants, 0.12));
    shoe(7, shoeY - lUp, 4);
    shoe(13, shoeY - rUp, 4);
  } else if (frame === 0) {
    px.rect(10, legTop, 4, legLen, look.pants).rect(11, legTop, 1, legLen - 1, shade(look.pants, 0.12));
    shoe(9, shoeY, 5);
  } else {
    const s = frame === 1 ? 1 : -1;
    px.rect(9 - s, legTop, 3, legLen, look.pants).rect(12 + s, legTop, 3, legLen, shade(look.pants, -0.15));
    shoe(8 - s, shoeY, 4);
    shoe(12 + s, shoeY, 4, shade(look.shoes, 0.1));
  }

  // ---- 몸통과 팔 ----
  const front = f === 'down' || f === 'up';
  const tx = front ? 7 : 8, tw = front ? 10 : 8, ty = 17 + o, th = legTop - ty + 1;
  px.rrect(tx, ty, tw, th, look.shirt, 1);
  if (f !== 'up') px.rect(tx + 1, ty + 1, 1, th - 3, shade(look.shirt, 0.2)); // 몸통 하이라이트
  if (look.check) for (let y = ty + 1; y < legTop; y += 2) for (let x = tx + (y % 4 === 0 ? 0 : 1); x < tx + tw; x += 2) px.set(x, y, shirtD);
  if (look.vest) {
    if (f === 'down') px.rect(7, ty + 1, 3, th - 2, look.vest).rect(14, ty + 1, 3, th - 2, look.vest).rect(7, ty + 5, 10, 1, '#f4f7fb');
    else if (f === 'up') px.rect(7, ty + 1, 10, th - 2, look.vest).rect(7, ty + 5, 10, 1, '#f4f7fb');
    else px.rect(8, ty + 1, 8, th - 2, look.vest).rect(8, ty + 5, 8, 1, '#f4f7fb');
  }
  const wrist = (x: number, y: number): void => { if (look.watch) px.set(x, y, look.watch); };
  if (f === 'down') {
    const sL = frame === 1 ? 1 : 0, sR = frame === 2 ? 1 : 0;
    px.rect(6, ty + 1, 1, 6 - sL, look.shirt).set(6, ty + 7 - sL, look.skin);
    px.rect(17, ty + 1, 1, 6 - sR, look.shirt).set(17, ty + 7 - sR, look.skin);
    wrist(17, ty + 6 - sR);
    if (look.hood) px.rect(8, ty, 8, 2, shirtD).set(10, ty + 2, '#ffffff').set(13, ty + 2, '#ffffff').rect(9, ty + 5, 6, 2, shirtD);
    if (look.collar) px.set(9, ty, '#ffffff').set(10, ty, '#ffffff').set(13, ty, '#ffffff').set(14, ty, '#ffffff');
    if (look.tie) px.rect(11, ty + 1, 2, 5, look.accent).set(11, ty, shade(look.accent, -0.2)).set(12, ty, shade(look.accent, -0.2));
    if (look.lapels) for (let i = 0; i < 4; i++) px.set(8 + i, ty + i, look.accent).set(15 - i, ty + i, look.accent);
    if (look.badge) {
      for (let i = 0; i < 3; i++) px.set(9 + i, ty + i, look.accent).set(14 - i, ty + i, look.accent);
      px.rect(11, ty + 3, 2, 3, '#ffffff').set(11, ty + 4, look.accent);
    }
    if (look.visitor) px.rect(14, ty + 3, 2, 2, '#ffe14d');
    if (look.brooch) px.set(15, ty + 2, '#fff8e6').set(15, ty + 3, look.brooch).set(16, ty + 3, look.brooch);
    if (look.clipboard) px.rect(3, ty + 3, 4, 5, '#c98f5a').rect(4, ty + 4, 2, 3, '#ffffff').set(4, ty + 3, '#8b9bb8');
  } else if (f === 'up') {
    px.rect(6, ty + 1, 1, 6, look.shirt).rect(17, ty + 1, 1, 6, look.shirt);
    px.set(6, ty + 7, look.skin).set(17, ty + 7, look.skin);
    wrist(6, ty + 6);
    if (look.hood) px.rect(8, ty, 8, 3, shirtD);
  } else {
    const sw = frame === 0 ? 0 : frame === 1 ? -1 : 1;
    px.rect(11 + sw, ty + 1, 2, 6, shirtD).rect(11 + sw, ty + 7, 2, 1, look.skin);
    wrist(11 + sw, ty + 6);
    if (look.hood) px.rect(12, ty, 4, 3, shirtD);
    else if (look.badge || look.collar) px.set(8, ty, look.collar ? '#ffffff' : look.accent);
  }

  // ---- 머리 ----
  const blush = '#e8a090';
  if (f === 'down') {
    px.rrect(6, 5 + o, 12, 12, look.skin, 3);
    px.rect(7, 16 + o, 10, 1, shade(look.skin, -0.06));
    px.set(5, 11 + o, look.skin).set(18, 11 + o, look.skin).set(5, 12 + o, skinD).set(18, 12 + o, skinD);
    drawEyeFront(px, 8, 10 + o, iris); drawEyeFront(px, 13, 10 + o, iris);
    px.set(7, 14 + o, blush).set(8, 14 + o, blush).set(15, 14 + o, blush).set(16, 14 + o, blush);
    px.set(11, 15 + o, PAL.mouth).set(12, 15 + o, PAL.mouth);
    if (look.glasses) for (const gx of [7, 12]) {
      px.rect(gx + 1, 9 + o, 3, 1, look.glasses).rect(gx + 1, 14 + o, 3, 1, look.glasses).rect(gx, 10 + o, 1, 4, look.glasses).rect(gx + 4, 10 + o, 1, 4, look.glasses);
    }
    stamp(px, hair.front, pal, look.skin, o);
    stampBoth(px, hair.sym, pal, look.skin, o, false);
    stamp(px, hair.acc, pal, look.skin, o);
  } else if (f === 'left') {
    px.rrect(7, 2 + o, 13, 13, pal.base, 4);
    px.rrect(6, 5 + o, 10, 12, look.skin, 3);
    px.set(5, 11 + o, look.skin).rect(4, 12 + o, 4, 1, look.skin)
      .rect(5, 13 + o, 4, 1, look.skin);
    px.rect(6, 14 + o, 5, 2, look.skin).rect(8, 16 + o, 5, 1, shade(look.skin, -0.06));
    px.set(7, 14 + o, mixHex(look.skin, '#8b544a', 0.60));

    const ex = 6, ey = 10 + o;
    px.rect(ex, ey, 2, 1, PAL.eye)
      .set(ex, ey + 1, shade(iris, -0.45)).set(ex + 1, ey + 1, '#fff6eb')
      .set(ex, ey + 2, iris).set(ex + 1, ey + 2, shade(iris, 0.4));
    px.set(9, 13 + o, mixHex(look.skin, '#d78271', 0.32));
    px.set(11, 12 + o, skinD).set(11, 13 + o, mixHex(look.skin, '#d78271', 0.41));

    if (look.glasses) {
      px.rect(5, 9 + o, 4, 1, look.glasses)
        .rect(8, 10 + o, 1, 3, look.glasses).rect(6, 13 + o, 2, 1, look.glasses)
        .rect(9, 10 + o, 3, 1, look.glasses);
    }
    const keepFront: Keep = (x, y) => y <= 9 ? x >= 4 : x >= 12;
    stamp(px, hair.front, pal, look.skin, o, false, keepFront);
    stampBoth(px, hair.sym, pal, look.skin, o, false, keepFront);
    stamp(px, SIDE_HAIR, pal, look.skin, o);
    stamp(px, hair.acc, pal, look.skin, o, false, (x) => x >= 3);
  } else {
    // 뒷모습: 머리 전체를 머리카락으로 덮고, 정면 격자를 좌우반전해서 얹는다. 긴 머리는 몸 위로 내려온다.
    const longHair = !!(hair.back || hair.backSym);
    px.rrect(6, 4 + o, 12, 13, pal.base, 3);
    if (!longHair) px.rect(9, 15 + o, 6, 2, skinD); // 목덜미
    px.set(5, 11 + o, look.skin).set(18, 11 + o, look.skin);
    stamp(px, hair.front, pal, look.skin, o, true, (x, y) => y <= 9 || x < 7 || x > 16);
    stampBoth(px, hair.sym, pal, look.skin, o, true);
    stamp(px, hair.back, pal, look.skin, o, true);
    stampBoth(px, hair.backSym, pal, look.skin, o, true);
    px.rect(9, 3 + o, 6, 1, tones(pal.base).l); // 뒤통수 광택
    stamp(px, hair.acc, pal, look.skin, o, true);
  }

  for (let i = 0; i < px.d.length; i++) { const c = px.d[i]; if (c) px.d[i] = grade(c); }
  px.outline(inkOutline);
  return flip ? px.mirror() : px;
}

/** 발밑 그림자 + 캐릭터 */
export function drawCharFrame(ctx: CanvasRenderingContext2D, look: CharLook, facing: Facing, frame: number, ox: number, oy: number, s = 1): void {
  ctx.fillStyle = PAL.shadow;
  ctx.fillRect(ox + 7 * s, oy + 30 * s, 10 * s, 2 * s);
  ctx.fillRect(ox + 6 * s, oy + 31 * s, 12 * s, s);
  drawChar(look, facing, frame).draw(ctx, ox, oy, s);
}

// ---------------- 코스튬 ----------------
/** 아이템 id별 외형 변화. 없는 id는 슬롯 기본 규칙(아이템 색)으로 칠한다. */
const OUTFIT_LOOKS: Record<string, Partial<CharLook>> = {
  hair_twoblock: { hairId: 'hair_twoblock' },
  hair_bob: { hairId: 'hair_bob' },
  hair_rose: { hairId: 'hair_rose' },
  hair_idol: { hairId: 'hair_idol' },
  hair_cotton: { hairId: 'hair_cotton' },
  hair_regent: { hairId: 'hair_regent' },
  hair_wolf: { hairId: 'hair_wolf' },
  hair_drill: { hairId: 'hair_drill' },
  hair_galaxy: { hairId: 'hair_galaxy' },
  hair_royal: { hairId: 'hair_royal' },
  top_check: { shirt: '#f08080', check: true, badge: true, accent: '#a33a3a' },
  top_hoodie: { shirt: '#9aa3b2', hood: true, badge: false, collar: false, tie: false },
  top_blazer: { shirt: '#3d5a9e', collar: true, tie: true, accent: '#ffd56b', badge: false },
  bottom_jogger: { pants: '#5b6474' },
  bottom_slacks: { pants: '#2b2f3d' },
  shoes_runner: { shoes: '#f4f7fb' },
  shoes_safety: { shoes: '#d9a521' },
  acc_glasses: { glasses: '#4fb6ec' },
  acc_watch: { watch: '#38d8f0' },
  set_suit: { shirt: '#2a2f45', pants: '#2a2f45', collar: true, tie: true, accent: '#c0392b', badge: false },
  top_tweed: { shirt: '#ad8dc9', check: true, collar: true, lapels: true, accent: '#f2dafa', badge: false },
  top_velvet: { shirt: '#41456f', collar: true, lapels: true, accent: '#777ba8', badge: false },
  bottom_pleats: { pants: '#d8b18b', crease: '#f1d3ab' },
  shoes_loafers: { shoes: '#883e51', shoeTrim: '#edb679' },
  acc_brooch: { brooch: '#ffe5ab' },
  // 뽑기 코스튬: 실제 그림은 CostumeArt.ts
  gacha_idol: { costume: 'gacha_idol' },
  gacha_santa: { costume: 'gacha_santa' },
  gacha_suit: { costume: 'gacha_suit' },
  gacha_valkyrie: { costume: 'gacha_valkyrie' },
  gacha_dino: { costume: 'gacha_dino' },
  gacha_mouse: { costume: 'gacha_mouse' },
  gacha_cloi: { costume: 'gacha_cloi' },
};

export interface OutfitItem { id: string; slots: readonly string[]; color: number }

/** ownHair: 뽑기 코스튬을 입었을 때 전용 머리 대신 내 머리(기본 머리 또는 착용한 헤어)를 쓴다 */
export function lookWithOutfit(base: CharLook, items: readonly OutfitItem[], ownHair = false): CharLook {
  let look: CharLook = { ...base, ownHair };
  for (const it of items) {
    const o = OUTFIT_LOOKS[it.id];
    if (o) { look = { ...look, ...o }; continue; }
    const c = toHex(it.color);
    for (const s of it.slots) {
      if (s === 'top') look.shirt = c;
      else if (s === 'bottom') look.pants = c;
      else if (s === 'shoes') look.shoes = c;
      else if (s === 'acc') look.glasses = c;
    }
  }
  return look;
}

// ---------------- 타일 ----------------
function deskBase(p: Px, top: string = PAL.desk, edge: string = PAL.deskEdge): void {
  p.rect(1, 6, 14, 6, top).rect(1, 12, 14, 2, edge);
  p.rect(2, 14, 1, 2, PAL.deskLeg).rect(13, 14, 1, 2, PAL.deskLeg);
}

export function floorTile(): Px {
  const p = new Px(16, 16).rect(0, 0, 16, 16, PAL.floor);
  p.rect(0, 15, 16, 1, PAL.floorLine).rect(15, 0, 1, 16, PAL.floorLine); // 타일 줄눈
  p.rect(1, 1, 3, 1, PAL.floorHi).set(1, 2, PAL.floorHi); // 광택
  return p;
}

export function garageTile(): Px {
  const p = new Px(16, 16).rect(0, 0, 16, 16, PAL.garage);
  for (const [x, y] of [[2, 3], [9, 1], [13, 7], [5, 11], [11, 13], [1, 14], [7, 6]]) p.set(x, y, PAL.garageSpeck);
  return p;
}

/** 타일 하나. 시설 타일은 바닥 위에 겹쳐 그려지므로 빈 칸은 투명으로 둔다. */
export function tilePx(name: TileName): Px {
  const p = new Px(16, 16);
  let outlined = true;
  switch (name) {
    case 'floor': return floorTile();
    case 'garage': return garageTile();
    case 'wall': // 아래가 바닥인 벽 = 정면 (창문은 OfficeScene에서 일부 칸에만 wall_window로)
      p.rect(0, 0, 16, 3, PAL.wallTop).rect(0, 3, 16, 9, PAL.wallFace).rect(0, 11, 16, 1, PAL.wallTrim).rect(0, 12, 16, 4, PAL.wallBase);
      return p;
    case 'wall_window':
      p.rect(0, 0, 16, 3, PAL.wallTop).rect(0, 3, 16, 9, PAL.wallFace).rect(0, 11, 16, 1, PAL.wallTrim).rect(0, 12, 16, 4, PAL.wallBase);
      p.rect(4, 4, 8, 6, PAL.window).rect(4, 4, 8, 1, '#ffffff').rect(7, 4, 1, 6, '#ffffff').rect(3, 10, 10, 1, PAL.wallTrim);
      return p;
    case 'wall_top':
      return p.rect(0, 0, 16, 16, PAL.wallTop).rect(0, 0, 16, 1, shade(PAL.wallTop, 0.15));
    case 'door':
      p.rect(0, 0, 16, 3, PAL.wallTop).rect(0, 3, 16, 13, PAL.wallFace);
      p.rect(3, 3, 10, 13, PAL.door).rect(3, 3, 10, 1, PAL.doorDark).rect(3, 3, 1, 13, PAL.doorDark).rect(12, 3, 1, 13, PAL.doorDark);
      p.set(10, 10, PAL.gold).rect(5, 5, 6, 3, shade(PAL.door, 0.35));
      return p;
    case 'pc':
      deskBase(p);
      p.rect(4, 1, 8, 7, PAL.mon).rect(5, 2, 6, 4, PAL.screen).rect(5, 2, 2, 1, PAL.screenHi).rect(7, 8, 2, 1, PAL.mon);
      p.rect(4, 10, 6, 1, shade(PAL.desk, -0.25)).set(11, 10, shade(PAL.desk, -0.3));
      break;
    case 'build':
      p.rect(2, 1, 12, 14, PAL.build).rect(2, 13, 12, 2, PAL.buildDark);
      p.rect(4, 3, 8, 2, PAL.buildDark).rect(4, 7, 8, 2, PAL.buildDark).rect(4, 11, 8, 1, PAL.buildDark);
      p.set(5, 3, PAL.led).set(7, 3, PAL.led).set(5, 7, PAL.red).set(7, 7, PAL.led).set(10, 3, '#ffffff');
      break;
    case 'car':
      p.rect(2, 1, 12, 14, PAL.car);
      p.rect(1, 3, 1, 3, PAL.carDark).rect(14, 3, 1, 3, PAL.carDark).rect(1, 10, 1, 3, PAL.carDark).rect(14, 10, 1, 3, PAL.carDark);
      p.rect(4, 3, 8, 3, PAL.glass).rect(4, 10, 8, 2, PAL.glass).rect(4, 6, 8, 4, shade(PAL.car, -0.08));
      p.set(3, 1, PAL.headlight).set(12, 1, PAL.headlight).set(3, 14, PAL.red).set(12, 14, PAL.red);
      break;
    case 'inbox':
      deskBase(p);
      p.rect(3, 4, 10, 6, PAL.inbox).rect(3, 9, 10, 1, shade(PAL.inbox, -0.25));
      p.rect(4, 2, 7, 5, PAL.paper).rect(5, 3, 5, 1, PAL.ink).rect(5, 5, 4, 1, PAL.ink);
      break;
    case 'coffee':
      p.rect(3, 2, 10, 12, PAL.coffee).rect(3, 13, 10, 2, PAL.coffeeDark);
      p.rect(5, 4, 6, 2, PAL.coffeeDark).set(6, 4, PAL.red).rect(6, 8, 4, 4, PAL.coffeeDark).rect(7, 10, 2, 2, '#ffffff');
      break;
    case 'sub_desk':
      deskBase(p);
      p.rect(1, 2, 14, 4, PAL.sub).rect(1, 2, 14, 1, PAL.subDark);
      p.rect(9, 6, 4, 3, PAL.mon).rect(10, 6, 2, 2, PAL.screen);
      break;
    case 'boss_desk':
      deskBase(p, PAL.boss, PAL.bossDark);
      p.rect(5, 8, 6, 2, PAL.gold).rect(6, 8, 4, 1, shade(PAL.gold, -0.3));
      p.rect(11, 4, 3, 3, PAL.plant).set(12, 7, PAL.pot);
      break;
    case 'locked': // 천을 덮어 둔 빈 책상 + 자물쇠
      deskBase(p, PAL.cover, PAL.coverDark);
      p.rect(1, 4, 14, 3, PAL.cover).rect(3, 4, 1, 9, PAL.coverDark).rect(12, 4, 1, 9, PAL.coverDark);
      p.rect(6, 7, 4, 4, PAL.gold).rect(7, 5, 2, 2, PAL.coverDark).set(8, 9, PAL.bossDark);
      break;
    default:
      outlined = false;
  }
  if (outlined) p.outline(softOutline);
  return p;
}
