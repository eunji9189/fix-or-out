/**
 * 도트 아트 생성기 (M8, 시안 A "파스텔 SD" 확정).
 * 이미지 파일 대신 코드로 픽셀을 찍는다. 캐릭터 16x24 (4방향 x 걷기 3프레임), 타일 16x16.
 * 외곽선은 부위 색을 진하게 한 같은 계열 색으로 자동 생성한다 (검정 외곽선 대신 부드러운 느낌).
 * 시안 원본: tools/art-concepts/
 */
import type { Facing, TileName } from '../config/assets';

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
  eye: '#3b2a33', blush: '#f7a8a8', mouth: '#e0727c', shadow: 'rgba(80,50,60,0.22)',
};

// ---------------- 캐릭터 ----------------
export type HairStyle = 'short' | 'long' | 'side' | 'bowl' | 'bob';
export interface CharLook {
  skin: string; hair: string; hairStyle: HairStyle;
  shirt: string; accent: string; pants: string; shoes: string;
  badge?: boolean; collar?: boolean; tie?: boolean; visitor?: boolean; hood?: boolean; check?: boolean;
  glasses?: string; watch?: string;
  lapels?: boolean; crease?: string; shoeTrim?: string; brooch?: string;
  iris?: string; // 눈동자 색 (없으면 갈색)
}

export const LOOKS: Record<'playerM' | 'playerF' | 'boss' | 'sub' | 'client' | 'dispatcher', CharLook> = {
  dispatcher: { iris: '#8a5a2a', skin: '#f5cfae', hair: '#3b2f2a', hairStyle: 'bowl', shirt: '#ffe14d', accent: '#ff9b3d', pants: '#475066', shoes: '#2a2a33', check: false, badge: true }, // 배차 담당: 형광 조끼
  playerM: { iris: '#4f7fe0', skin: '#ffd9b8', hair: '#4a3530', hairStyle: 'short', shirt: '#6fa8ff', accent: '#2d4fa8', pants: '#3d4a66', shoes: '#2a2a33', badge: true },
  playerF: { iris: '#a560e0', skin: '#ffdcc2', hair: '#6b3f35', hairStyle: 'long', shirt: '#ff9ec7', accent: '#c2457d', pants: '#4a4466', shoes: '#3a2a35', badge: true },
  boss: { iris: '#6b5a4a', skin: '#f2c9a5', hair: '#8a8a94', hairStyle: 'side', shirt: '#4b4f66', accent: '#e04848', pants: '#33364a', shoes: '#1f1f26', glasses: '#2a2a33', collar: true, tie: true },
  sub: { iris: '#3f9a62', skin: '#ffd9b8', hair: '#2f2a2a', hairStyle: 'bowl', shirt: '#7ed492', accent: '#2f8a4a', pants: '#475066', shoes: '#2a2a33', badge: true },
  client: { iris: '#8a4fc0', skin: '#f5cfae', hair: '#3a2c4a', hairStyle: 'short', shirt: '#a77bdc', accent: '#ffffff', pants: '#3b3350', shoes: '#26202e', visitor: true, collar: true },
};

const HEAD = { x: 2, y: 1, w: 12, h: 12 }; // 머리가 큰 SD 비율

/** 정면 눈 하나 (3x4). 속눈썹 / 하이라이트+동공 / 홍채 / 밝은 홍채. 빛은 왼쪽 위에서 온다. */
function drawEyeFront(px: Px, x: number, y: number, iris: string): void {
  const pupil = shade(iris, -0.55);
  const light = shade(iris, 0.45);
  px.rect(x, y, 3, 1, PAL.eye);
  px.set(x, y + 1, '#ffffff').set(x + 1, y + 1, pupil).set(x + 2, y + 1, pupil);
  px.set(x, y + 2, iris).set(x + 1, y + 2, pupil).set(x + 2, y + 2, iris);
  px.rect(x, y + 3, 3, 1, light).set(x + 2, y + 3, '#ffffff');
}
const LEG_Y = 18;

/** 캐릭터 한 프레임. right는 left를 좌우반전한다. frame 0=서 있기, 1/2=걷기 */
export function drawChar(look: CharLook, facing: Facing, frame: number): Px {
  const flip = facing === 'right';
  const f = flip ? 'left' : facing;
  const px = new Px(16, 24);
  const bob = frame === 0 ? 0 : 1;
  const top = HEAD.y + bob;
  const bodyTop = HEAD.y + HEAD.h + bob;
  const shirtD = shade(look.shirt, -0.18);
  const skinD = shade(look.skin, -0.12);
  const legH = 21 - LEG_Y;
  const shoe = (x: number, y: number, width: number, color = look.shoes): void => {
    px.rect(x, y, width, 1, color);
    if (look.shoeTrim && f !== 'up') px.set(x + 1, y, look.shoeTrim);
  };

  // 다리와 신발
  if (f === 'down' || f === 'up') {
    const lUp = frame === 1 ? 1 : 0, rUp = frame === 2 ? 1 : 0;
    px.rect(5, LEG_Y, 3, legH - lUp, look.pants).rect(8, LEG_Y, 3, legH - rUp, look.pants);
    if (look.crease && f === 'down') {
      px.rect(6, LEG_Y + 1, 1, legH - lUp - 1, look.crease).rect(9, LEG_Y + 1, 1, legH - rUp - 1, look.crease);
    }
    shoe(5, 21 - lUp, 3);
    shoe(8, 21 - rUp, 3);
  } else if (frame === 0) {
    px.rect(6, LEG_Y, 4, legH, look.pants);
    shoe(5, 21, 5);
  } else {
    const s = frame === 1 ? 1 : -1;
    px.rect(6 - s, LEG_Y, 2, legH, look.pants).rect(8 + s, LEG_Y, 2, legH, shade(look.pants, -0.15));
    shoe(5 - s, 21, 3);
    shoe(8 + s, 21, 3, shade(look.shoes, 0.1));
  }

  // 몸통과 팔
  const front = f === 'down' || f === 'up';
  const tx = front ? 4 : 5, tw = front ? 8 : 6;
  px.rrect(tx, bodyTop, tw, LEG_Y - bodyTop + 1, look.shirt, 1);
  if (look.check) for (let y = bodyTop + 1; y < LEG_Y; y += 2) for (let x = tx + (y % 4 === 0 ? 0 : 1); x < tx + tw; x += 2) px.set(x, y, shirtD);
  const arm = Math.max(2, LEG_Y - bodyTop - 1); // 팔 길이 (손 제외)
  const wrist = (x: number, y: number): void => { if (look.watch) px.set(x, y, look.watch); };
  if (f === 'down') {
    const swingL = frame === 1 ? 1 : 0, swingR = frame === 2 ? 1 : 0;
    px.rect(3, bodyTop + 1, 1, arm - swingL, look.shirt).set(3, bodyTop + 1 + arm - swingL, look.skin);
    px.rect(12, bodyTop + 1, 1, arm - swingR, look.shirt).set(12, bodyTop + 1 + arm - swingR, look.skin);
    wrist(12, bodyTop + arm - swingR);
    if (look.hood) px.rect(5, bodyTop, 6, 1, shirtD).set(6, bodyTop + 1, '#ffffff').set(9, bodyTop + 1, '#ffffff');
    if (look.collar) px.set(7, bodyTop, '#ffffff').set(8, bodyTop, '#ffffff');
    if (look.tie) px.rect(7, bodyTop + 1, 2, arm, look.accent);
    if (look.lapels) {
      px.set(5, bodyTop, look.accent).set(6, bodyTop + 1, look.accent).set(7, bodyTop + 2, look.accent);
      px.set(10, bodyTop, look.accent).set(9, bodyTop + 1, look.accent).set(8, bodyTop + 2, look.accent);
      px.set(8, bodyTop + 3, '#ffe5ab');
    }
    if (look.badge) {
      px.set(6, bodyTop, look.accent).set(9, bodyTop, look.accent).set(6, bodyTop + 1, look.accent).set(9, bodyTop + 1, look.accent);
      px.rect(7, bodyTop + 2, 2, 2, '#ffffff').set(7, bodyTop + 3, look.accent);
    }
    if (look.visitor) px.rect(9, bodyTop + 2, 2, 2, '#ffe14d');
    if (look.brooch) px.set(10, bodyTop + 1, '#fff8e6').set(10, bodyTop + 2, look.brooch).set(11, bodyTop + 2, look.brooch);
  } else if (f === 'up') {
    px.rect(3, bodyTop + 1, 1, arm, look.shirt).rect(12, bodyTop + 1, 1, arm, look.shirt);
    px.set(3, bodyTop + 1 + arm, look.skin).set(12, bodyTop + 1 + arm, look.skin);
    wrist(3, bodyTop + arm);
    if (look.hood) px.rect(5, bodyTop, 6, 2, shirtD);
  } else {
    const sw = frame === 0 ? 0 : frame === 1 ? -1 : 1;
    px.rect(7 + sw, bodyTop + 1, 2, arm, shirtD).rect(7 + sw, bodyTop + 1 + arm, 2, 1, look.skin);
    wrist(7 + sw, bodyTop + arm);
    if (look.hood) px.rect(8, bodyTop, 3, 2, shirtD);
    else if (look.badge || look.collar) px.set(5, bodyTop, look.collar ? '#ffffff' : look.accent);
  }

  // 머리
  const { x: L, w: hw, h: hh } = HEAD;
  const R = L + hw - 1;
  const hairHi = shade(look.hair, 0.35);
  const iris = look.iris ?? '#7a4a2a';
  const ey = top + 6; // 눈 윗줄(속눈썹)
  px.rrect(L, top, hw, hh, look.hair, 3); // 둥근 머리
  if (f === 'down') {
    // 긴 머리/단발은 얼굴 옆으로 내려오는 머리카락
    if (look.hairStyle === 'long') px.rect(L - 1, top + 8, 2, 7, look.hair).rect(R, top + 8, 2, 7, look.hair);
    if (look.hairStyle === 'bob') px.rect(L - 1, top + 8, 2, 4, look.hair).rect(R, top + 8, 2, 4, look.hair);
    px.rect(L + 1, top + 4, hw - 2, 7, look.skin).rect(L + 2, top + hh - 1, hw - 4, 1, look.skin);
    // 앞머리: 문자열 한 줄 = x L..R (h 머리, s 피부)
    const bangs: Record<HairStyle, string[]> = {
      short: ['hhshhhhhhshh', 'hssshhsssssh'],
      long: ['hhhhhsshhhhh', 'hhshssssshhh'],
      bob: ['hhhhhhhhhhhh', 'hhshhsshhshh'],
      bowl: ['hhhhhhhhhhhh', 'hhshhshhshhh'],
      side: ['hhhhhhhhhshh', 'hhhhhssssssh'],
    };
    bangs[look.hairStyle].forEach((row, dy) => {
      for (let i = 0; i < hw; i++) {
        const ch = row[i];
        if (ch === 'h') px.set(L + i, top + 4 + dy, look.hair);
        else if (ch === 's') px.set(L + i, top + 4 + dy, look.skin);
      }
    });
    if (look.hairStyle === 'long' || look.hairStyle === 'bob') px.rect(L, top + 6, 1, 4, look.hair).rect(R, top + 6, 1, 4, look.hair);
    px.rect(L + 3, top + 2, 2, 1, hairHi).set(L + 5, top + 1, hairHi).rect(R - 3, top + 2, 1, 1, hairHi); // 머리 광택
    for (const ex of [L + 2, R - 4]) drawEyeFront(px, ex, ey, iris);
    px.set(L + 1, ey + 4, PAL.blush).set(R - 1, ey + 4, PAL.blush);
    px.set(7, ey + 4, PAL.mouth).set(8, ey + 4, PAL.mouth);
    if (look.glasses) {
      const g = look.glasses;
      px.rect(L + 1, ey - 1, hw - 2, 1, g).rect(L + 1, ey, 1, 4, g).rect(R - 1, ey, 1, 4, g);
    }
  } else if (f === 'left') {
    // 옆얼굴: 이전 모양 유지 + 턱 뒤쪽을 옆머리 가닥으로 덮어 네모턱을 줄인다
    const half = Math.floor(hw / 2);
    const fy = top + 4;
    px.rect(L + 1, fy + 1, half, hh - 6, look.skin).rect(L + 2, top + hh - 1, half - 1, 1, look.skin);
    if (look.hairStyle !== 'side' && look.hairStyle !== 'bowl') px.rect(L + 1, fy, 2, 1, look.skin);
    const ex = L + 2;
    px.rect(ex, ey, 2, 1, PAL.eye).set(ex, ey + 1, shade(iris, -0.55)).set(ex + 1, ey + 1, '#ffffff');
    px.set(ex, ey + 2, iris).set(ex + 1, ey + 2, iris).rect(ex, ey + 3, 2, 1, shade(iris, 0.45));
    px.set(ex + 3, ey + 4, PAL.blush).set(L + 1, ey + 4, PAL.mouth);
    if (look.glasses) px.rect(ex - 1, ey - 1, 5, 1, look.glasses).rect(ex + 3, ey, 1, 3, look.glasses);
    px.set(L + half + 1, ey + 1, skinD); // 귀
    // 옆머리 가닥: 턱 모서리 위로 내려온다
    px.set(L + half, top + hh - 3, look.hair).rect(L + half, top + hh - 2, 1, 2, look.hair).set(L + half - 1, top + hh - 1, look.hair);
    if (look.hairStyle === 'long') px.rect(R - 3, top + hh - 1, 3, 4, look.hair);
    if (look.hairStyle === 'bob') px.rect(R - 3, top + hh - 2, 3, 2, look.hair);
    px.rect(L + 5, top + 2, 3, 1, hairHi).set(L + 8, top + 1, hairHi);
  } else {
    if (look.hairStyle === 'long') px.rect(L, top + hh - 1, hw, 4, look.hair).rect(L + 1, top + hh + 3, hw - 2, 1, look.hair);
    else if (look.hairStyle === 'bob') px.rect(L - 1, top + 8, hw + 2, 4, look.hair);
    else px.rect(L + 4, top + hh - 1, hw - 8, 1, skinD); // 목덜미
    px.rect(L + 3, top + 2, 6, 1, hairHi);
  }

  px.outline(softOutline);
  return flip ? px.mirror() : px;
}

/** 발밑 그림자 + 캐릭터 */
export function drawCharFrame(ctx: CanvasRenderingContext2D, look: CharLook, facing: Facing, frame: number, ox: number, oy: number, s = 1): void {
  ctx.fillStyle = PAL.shadow;
  ctx.fillRect(ox + 3 * s, oy + 22 * s, 10 * s, 2 * s);
  drawChar(look, facing, frame).draw(ctx, ox, oy, s);
}

// ---------------- 코스튬 ----------------
/** 아이템 id별 외형 변화. 없는 id는 슬롯 기본 규칙(아이템 색)으로 칠한다. */
const OUTFIT_LOOKS: Record<string, Partial<CharLook>> = {
  hair_twoblock: { hair: '#2b2530', hairStyle: 'short' },
  hair_bob: { hair: '#7a3b22', hairStyle: 'bob' },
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
  hair_rose: { hair: '#99516b', hairStyle: 'bob' },
  top_tweed: { shirt: '#ad8dc9', check: true, collar: true, lapels: true, accent: '#f2dafa', badge: false },
  top_velvet: { shirt: '#41456f', collar: true, lapels: true, accent: '#777ba8', badge: false },
  bottom_pleats: { pants: '#d8b18b', crease: '#f1d3ab' },
  shoes_loafers: { shoes: '#883e51', shoeTrim: '#edb679' },
  acc_brooch: { brooch: '#ffe5ab' },
};

export interface OutfitItem { id: string; slots: readonly string[]; color: number }

export function lookWithOutfit(base: CharLook, items: readonly OutfitItem[]): CharLook {
  let look: CharLook = { ...base };
  for (const it of items) {
    const o = OUTFIT_LOOKS[it.id];
    if (o) { look = { ...look, ...o }; continue; }
    const c = toHex(it.color);
    for (const s of it.slots) {
      if (s === 'hair') look.hair = c;
      else if (s === 'top') look.shirt = c;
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
