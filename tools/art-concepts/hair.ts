/**
 * 헤어·인물 시안 (24x32). 컨펌되면 src/core/PixelArt.ts로 옮긴다.
 * 머리카락은 문자 격자로 직접 찍는다.
 *   d 진한색 / m 기본색 / l 밝은색 / h 광택 / q 뽀글 질감 (머리색)
 *   c a b = 보조색 진한/기본/밝은 (투톤, 브릿지)
 *   r R 리본 밝은/진한, g 금장식, w 진주·흰색, y 별, e 보석, k 검정, s 피부
 *   back 격자는 몸 뒤, front는 얼굴 위, sym은 front와 같지만 좌우로 한 번 더 찍는다(backSym도 같음).
 */
import { Px, shade, drawCharFrame, LOOKS, lookWithOutfit, PAL } from '../../src/core/PixelArt';
import bgDefault from '../../src/assets/office/theme-default.png';
import bgSunset from '../../src/assets/office/theme-sunset.png';
import bgMagic from '../../src/assets/office/theme-magic.png';
import bgChristmas from '../../src/assets/office/theme-christmas.png';
const BG_SRC = { default: bgDefault, sunset: bgSunset, magic: bgMagic, christmas: bgChristmas };

const W = 24, H = 32, OY = 1;
// 새 기본 배경(회색 도시 사무실) 화풍: 거의 검정에 가까운 갈색 외곽선(#231d1a), 슬레이트·강철 톤, 황동빛 포인트, 강한 명암
const INK = '#231d1a';
function mixHex(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  return '#' + [16, 8, 0].map((sh) => Math.round(((pa >> sh) & 255) * (1 - t) + ((pb >> sh) & 255) * t).toString(16).padStart(2, '0')).join('');
}
/** 색 보정: 채도를 낮추고, 어두운 쪽은 더 깊게(명암 강화), 밝은 쪽은 크림색(#e8d7c5) 쪽으로 당긴다 */
function grade(c: string): string {
  const [h, sat, l] = hsl(c);
  const l2 = l < 0.5 ? l * 0.82 : 0.41 + (l - 0.5) * 1.0;
  const g = fromHsl(h, sat * 0.68, l2);
  return l > 0.6 ? mixHex(g, '#e8d7c5', 0.12) : mixHex(g, '#3a404a', 0.06);
}
const outlineOf = (c: string): string => mixHex(shade(c, -0.6), INK, 0.75);

interface HairPal { base: string; alt?: string; tip?: { from: number; base: string }; acc?: Record<string, string> }
interface HairDef {
  id: string; label: string; price?: string; note?: string;
  pal: HairPal;
  back?: string[]; front?: string[]; sym?: string[]; backSym?: string[]; acc?: string[];
}

// 밝기만 올리면 진한 머리 광택이 회색이 되므로, 밝기와 채도를 같이 올리고 색상을 살짝 돌린다.
function hsl(hex: string): [number, number, number] {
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
const toneCache = new Map<string, Record<'d' | 'm' | 'l' | 'h', string>>();
function tones(base: string) {
  let t = toneCache.get(base);
  if (!t) {
    const [h, s, l] = hsl(base);
    t = { d: fromHsl(h - 10, s - 0.05, l * 0.64), m: base, l: fromHsl(h + 6, s + 0.08, l + (1 - l) * 0.3), h: fromHsl(h + 12, s + 0.1, l + (1 - l) * 0.62) };
    toneCache.set(base, t);
  }
  return t;
}

const FIXED: Record<string, string> = {
  r: '#ff6f9a', R: '#c23a68', g: '#ffd45c', w: '#fff6fb', y: '#fff19a', e: '#7fe3ff', k: '#2c2433', p: '#ffb3d1', v: '#b48cff',
};

function colorFor(ch: string, x: number, y: number, pal: HairPal, skin: string): string | null {
  const lc = ch.toLowerCase();
  if (lc === 's') return skin;
  // 끝 그라데이션: 경계 두 줄은 체크무늬로 섞는다
  const tipped = !!pal.tip && (y >= pal.tip.from || (y >= pal.tip.from - 2 && (x + y) % 2 === 0));
  const main = tones(tipped ? pal.tip!.base : pal.base);
  const alt = tones(pal.alt ?? pal.base);
  if (pal.acc && pal.acc[ch]) return pal.acc[ch];
  switch (lc) {
    case 'd': return main.d;
    case 'm': return main.m;
    case 'l': return main.l;
    case 'h': return main.h;
    case 'c': return alt.d;
    case 'a': return alt.m;
    case 'b': return alt.l;
    case 'w': { // 물결 질감: 세로 가닥이 사인 곡선으로 흔들린다 (대문자 W만, 소문자 w는 진주)
      if (ch !== 'W') break;
      const k = (((x + Math.round(1.4 * Math.sin(y / 2.1 + x * 0.3))) % 4) + 4) % 4;
      return main[(['l', 'm', 'm', 'd'] as const)[k]];
    }
    case 'q': { // 뽀글 질감: 4x4 동그란 컬이 엇갈려 반복
      const ox = (x + (Math.floor(y / 4) % 2) * 2) % 4, oy = y % 4;
      const tile = ['mllm', 'lhmd', 'mmdd', 'dmdm'];
      return main[tile[oy][ox] as 'd' | 'm' | 'l' | 'h'];
    }
  }
  if (ch === 'R') return FIXED.R;
  return FIXED[lc] ?? null;
}

function stamp(px: Px, grid: string[] | undefined, pal: HairPal, skin: string, mirror = false): void {
  if (!grid) return;
  grid.forEach((row, y) => {
    if (row.length > W) console.warn('행이 24칸을 넘음', row);
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.' || ch === ' ') continue;
      const c = colorFor(ch, x, y, pal, skin);
      if (c) px.set(mirror ? W - 1 - x : x, y + OY, c);
    }
  });
}

// ---------------- 몸 ----------------
interface Body {
  skin: string; iris: string; shirt: string; pants: string; shoes: string; accent?: string;
  collar?: boolean; tie?: string; lapels?: string; lanyard?: string; vest?: string; apron?: string; robe?: string;
  scarf?: string; hoodie?: boolean; stripes?: string; buttons?: string; item?: 'box' | 'coffee' | 'flower' | 'book' | 'wand' | 'gift' | 'clipboard';
  glasses?: string; blush?: string; brows?: string; beard?: string;
}

const set = (px: Px, x: number, y: number, c: string): void => { px.set(x, y + OY, c); };
const rect = (px: Px, x: number, y: number, w: number, h: number, c: string): void => { px.rect(x, y + OY, w, h, c); };

function drawEye(px: Px, x: number, y: number, iris: string): void {
  const pupil = shade(iris, -0.55), light = shade(iris, 0.5);
  rect(px, x, y, 3, 1, '#3b2a33');
  set(px, x, y + 1, '#ffffff'); set(px, x + 1, y + 1, pupil); set(px, x + 2, y + 1, pupil);
  set(px, x, y + 2, iris); set(px, x + 1, y + 2, pupil); set(px, x + 2, y + 2, iris);
  rect(px, x, y + 3, 3, 1, light); set(px, x + 2, y + 3, '#ffffff');
}

function drawBodyAndFace(px: Px, b: Body): void {
  const shirtD = shade(b.shirt, -0.18);
  // 다리, 신발
  if (!b.robe) {
    rect(px, 8, 25, 3, 4, b.pants); rect(px, 13, 25, 3, 4, b.pants);
    rect(px, 9, 25, 1, 3, shade(b.pants, 0.12)); rect(px, 14, 25, 1, 3, shade(b.pants, 0.12));
  }
  rect(px, 7, 29, 4, 1, b.shoes); rect(px, 13, 29, 4, 1, b.shoes);
  set(px, 8, 29, shade(b.shoes, 0.3)); set(px, 14, 29, shade(b.shoes, 0.3));
  // 몸통
  px.rrect(7, 17 + OY, 10, 9, b.shirt, 1);
  rect(px, 8, 18, 1, 6, shade(b.shirt, 0.2)); // 몸통 하이라이트
  if (b.stripes) for (let y = 19; y < 25; y += 2) rect(px, 8, y, 8, 1, b.stripes);
  if (b.robe) { px.rrect(6, 18 + OY, 12, 11, b.robe, 1); rect(px, 11, 18, 2, 11, shade(b.robe, -0.2)); rect(px, 7, 19, 1, 8, shade(b.robe, 0.2)); }
  if (b.vest) { rect(px, 7, 18, 3, 8, b.vest); rect(px, 14, 18, 3, 8, b.vest); rect(px, 7, 22, 10, 1, '#f4f7fb'); }
  if (b.apron) { rect(px, 8, 20, 8, 8, b.apron); rect(px, 9, 18, 1, 2, b.apron); rect(px, 14, 18, 1, 2, b.apron); rect(px, 10, 22, 4, 2, shade(b.apron, -0.15)); }
  // 팔
  for (const ax of [6, 17]) { rect(px, ax, 18, 1, 6, b.robe ?? b.shirt); set(px, ax, 24, b.skin); }
  if (b.hoodie) { rect(px, 8, 17, 8, 2, shirtD); set(px, 10, 19, '#ffffff'); set(px, 13, 19, '#ffffff'); rect(px, 9, 22, 6, 2, shirtD); }
  if (b.collar) { set(px, 10, 17, '#ffffff'); set(px, 13, 17, '#ffffff'); set(px, 9, 17, '#ffffff'); set(px, 14, 17, '#ffffff'); }
  if (b.tie) { rect(px, 11, 18, 2, 5, b.tie); set(px, 11, 17, shade(b.tie, -0.2)); set(px, 12, 17, shade(b.tie, -0.2)); }
  if (b.lapels) { for (let i = 0; i < 4; i++) { set(px, 8 + i, 17 + i, b.lapels); set(px, 15 - i, 17 + i, b.lapels); } }
  if (b.buttons) for (let y = 19; y < 25; y += 2) set(px, 12, y, b.buttons);
  if (b.lanyard) { for (let i = 0; i < 3; i++) { set(px, 9 + i, 17 + i, b.lanyard); set(px, 14 - i, 17 + i, b.lanyard); } rect(px, 11, 20, 2, 3, '#ffffff'); set(px, 11, 21, b.lanyard); }
  if (b.scarf) { rect(px, 8, 17, 8, 2, b.scarf); rect(px, 14, 19, 2, 4, b.scarf); set(px, 9, 17, shade(b.scarf, 0.3)); set(px, 14, 22, shade(b.scarf, -0.25)); }
  // 손에 든 물건 (오른손 = 화면 왼쪽 x6)
  switch (b.item) {
    case 'box': rect(px, 3, 21, 5, 4, '#d9a066'); rect(px, 3, 22, 5, 1, '#b07a44'); set(px, 5, 21, '#f3d29b'); break;
    case 'coffee': rect(px, 4, 22, 3, 3, '#ffffff'); rect(px, 4, 23, 3, 1, '#9a6650'); set(px, 5, 21, '#e6e6e6'); break;
    case 'flower': rect(px, 4, 20, 1, 5, '#5fae5f'); set(px, 3, 19, '#ff8fb3'); set(px, 5, 19, '#ff8fb3'); set(px, 4, 18, '#ff8fb3'); set(px, 4, 19, '#ffe36b'); break;
    case 'book': rect(px, 3, 21, 4, 4, '#7b5cc4'); rect(px, 3, 21, 1, 4, '#4b3590'); set(px, 5, 22, '#ffe36b'); break;
    case 'wand': rect(px, 4, 19, 1, 6, '#8a5a3a'); set(px, 4, 18, '#fff19a'); set(px, 3, 18, '#fff19a'); set(px, 5, 18, '#fff19a'); set(px, 4, 17, '#fff19a'); break;
    case 'gift': rect(px, 3, 21, 5, 4, '#e8484f'); rect(px, 5, 21, 1, 4, '#ffd45c'); rect(px, 3, 22, 5, 1, '#ffd45c'); break;
    case 'clipboard': rect(px, 3, 20, 4, 5, '#c98f5a'); rect(px, 4, 21, 2, 3, '#ffffff'); set(px, 4, 20, '#8b9bb8'); break;
  }
  // 얼굴
  px.rrect(6, 5 + OY, 12, 12, b.skin, 3);
  rect(px, 7, 16, 10, 1, b.skin);
  set(px, 5, 11, b.skin); set(px, 18, 11, b.skin); set(px, 5, 12, shade(b.skin, -0.1)); set(px, 18, 12, shade(b.skin, -0.1));
  rect(px, 7, 16, 10, 1, shade(b.skin, -0.06));
  drawEye(px, 8, 10, b.iris); drawEye(px, 13, 10, b.iris);
  if (b.brows) { rect(px, 8, 9, 3, 1, b.brows); rect(px, 13, 9, 3, 1, b.brows); }
  const blush = b.blush ?? '#e8a090';
  set(px, 7, 14, blush); set(px, 8, 14, blush); set(px, 15, 14, blush); set(px, 16, 14, blush);
  set(px, 11, 15, PAL.mouth); set(px, 12, 15, PAL.mouth);
  if (b.beard) { rect(px, 8, 15, 8, 2, b.beard); set(px, 11, 15, PAL.mouth); set(px, 12, 15, PAL.mouth); rect(px, 9, 17, 6, 1, b.beard); }
  if (b.glasses) {
    const g = b.glasses;
    for (const gx of [7, 12]) { rect(px, gx + 1, 9, 3, 1, g); rect(px, gx + 1, 14, 3, 1, g); rect(px, gx, 10, 1, 4, g); rect(px, gx + 4, 10, 1, 4, g); }
  }
}

function drawPerson(hair: HairDef, body: Body): Px {
  const px = new Px(W, H);
  stamp(px, hair.back, hair.pal, body.skin);
  stamp(px, hair.backSym, hair.pal, body.skin); stamp(px, hair.backSym, hair.pal, body.skin, true);
  drawBodyAndFace(px, body);
  stamp(px, hair.front, hair.pal, body.skin);
  stamp(px, hair.sym, hair.pal, body.skin); stamp(px, hair.sym, hair.pal, body.skin, true);
  stamp(px, hair.acc, hair.pal, body.skin);
  for (let i = 0; i < px.d.length; i++) { const c = px.d[i]; if (c) px.d[i] = grade(c); }
  px.outline(outlineOf);
  return px;
}

// ---------------- 헤어 ----------------
const BASIC_M: HairDef[] = [
  {
    id: 'm_comma', label: '댄디 쉼표머리', note: '기본 · 남',
    pal: { base: '#7a4b38' },
    front: [
      '........dmmmmmmd',
      '......dmmlllllmmmd',
      '.....dmllhhhllmmmmd',
      '....dmllhhllllmmmmmd',
      '....dmlllllmmmmmmmmd',
      '....dmmmmmmmmmmmmmmd',
      '....dmd.dmmmmmmlmmmd',
      '....dm...dmmmmmmlmmd',
      '....dm.....ddmmmmlmd',
      '....dd.......dmmmdmd',
      '....d.............dd',
      '....d.............d',
    ],
  },
  {
    id: 'm_curtain', label: '애즈펌 가르마', note: '기본 · 남',
    pal: { base: '#33304a' },
    front: [
      '.......dmmmmmmmmd',
      '.....dmmllmddmllmmd',
      '....dmllhlmddmlhllmd',
      '....dmlhllmddmllhlmd',
      '...dmmllmmdmmdmmllmmd',
      '...dmmmmmmd..dmmmmmmd',
      '...dmlmmmd....dmmmlmd',
      '...dmlmmd......dmmlmd',
      '...dmlmd........dmlmd',
      '...dmmd..........dmmd',
      '...dmd............dmd',
      '...dd..............dd',
      '....d..............d',
    ],
  },
  {
    id: 'm_spike', label: '선셋 스파이크', note: '기본 · 남',
    pal: { base: '#e0713a' },
    front: [
      '......d....d....d',
      '.....dmd..dmd..dmd',
      '....dmlmddmlmddmlmd',
      '...dmlhlmmlhlmmlhlmd',
      '...dmllllmmllmmmmmmd',
      '...dmmmmmmmmmmmmmmmd',
      '...dmmdmmmdmmmdmmmmd',
      '....dmd.dmd.dmd.dmd',
      '....d.............d',
      '....d.............d',
    ],
  },
];

const BASIC_F: HairDef[] = [
  {
    id: 'f_wave', label: '리본 웨이브 롱', note: '기본 · 여',
    pal: { base: '#8a4a3a' },
    front: [
      '........dmmmmmmd',
      '......dmmlllllmmmd',
      '.....dmllhhhhllmmmd',
      '....dmllhhllllmmmmmd',
      '....dmlllmmmmmmmmmmd',
      '....dmmmmmmmmmmmmmmd',
      '....dmmdmmmmmmdmmmmd',
      '....dmd.dmd.dmd.dmmd',
      '....dmd..d...d...dmd',
      '....dm............md',
      '....dm............md',
      '...dml............lmd',
      '...dml............lmd',
      '...dmm............mmd',
      '....dm............md',
      '....dd............dd',
    ],
    back: [
      '', '', '', '',
      '...DWWWWWWWWWWWWWWWWD',
      '...DWWWWWWWWWWWWWWWWD',
      '...DWWWWWWWWWWWWWWWWD',
      '...DWWWWWWWWWWWWWWWWD',
      '...DWWWWWWWWWWWWWWWWD',
      '...DWWWWWWWWWWWWWWWWD',
      '...DWWWWWWWWWWWWWWWWD',
      '...DWWWWWWWWWWWWWWWWD',
      '...DWWWWWWWWWWWWWWWWD',
      '...DWWWWWWWWWWWWWWWWD',
      '...DWWWWWWWWWWWWWWWWD',
      '...DWWWWWWWWWWWWWWWWD',
      '..DWWWWWWWWWWWWWWWWWWD',
      '..DWWWWWWWWWWWWWWWWWWD',
      '..DWWWWWWWWWWWWWWWWWWD',
      '..DWWWWWWWWWWWWWWWWWWD',
      '..DWWWWWWWWWWWWWWWWWWD',
      '..DWWWWWWWWWWWWWWWWWWD',
      '...DWWWWWWWWWWWWWWWWD',
      '...DWWWD........DWWWD',
      '....DWWD........DWWD',
      '.....DD..........DD',
    ],
    acc: [
      '...............rrRrr',
      '...............rRgRr',
      '................r.r',
    ],
  },
  {
    id: 'f_bun', label: '양갈래 똥머리', note: '기본 · 여',
    pal: { base: '#4a3a5e' },
    front: [
      '...dmmd..........dmmd',
      '..dmlhmddmmmmmmddmlhmd',
      '..dmllmdmllllmmmdmllmd',
      '..dmmmdmlhhllmmmmdmmmd',
      '...ddmmllllmmmmmmmmdd',
      '....dmmmmmmmmmmmmmmd',
      '....dmmmmmmmmmmmmmmd',
      '....dmmdmmdmmdmmdmmd',
      '....dm............md',
      '....dm............md',
      '....dd............dd',
      '.....d............d',
    ],
    acc: [
      '', '', '', '',
      '...rr............rr',
    ],
  },
  {
    id: 'f_hime', label: '히메컷 스트레이트', note: '기본 · 여',
    pal: { base: '#2f3552' },
    front: [
      '........dmmmmmmd',
      '......dmmlllllmmmd',
      '.....dmllhhhhllmmmd',
      '....dmlhhllllllmmmmd',
      '....dmlllmmmmmmmmmmd',
      '....dmmmmmmmmmmmmmmd',
      '....dmmmmmmmmmmmmmmd',
      '....dmmmmmmmmmmmmmmd',
      '....dddmmmdmmdmmmddd',
      '....dml..........lmd',
      '....dml..........lmd',
      '....dml..........lmd',
      '....dml..........lmd',
      '....dml..........lmd',
      '....dml..........lmd',
      '....dmm..........mmd',
      '....ddd..........ddd',
    ],
    back: [
      '', '', '', '',
      ...Array(20).fill('...DMLMMMMMMMMMMMMLMD'),
      '...DMMMMMMMMMMMMMMMMD',
      '...DDDDDDDDDDDDDDDDDD',
    ],
  },
];

const STORE: HairDef[] = [
  {
    id: 'hair_twoblock', label: '깔끔한 투블럭', price: '5만원', note: '기존 상품 다듬기',
    pal: { base: '#2b2a3a', alt: '#55536a' },
    front: [
      '.......dmmmmmmmd',
      '.....dmllllllmmmd',
      '....dmlhhhhllmmmmd',
      '....dmlhllllmmmmmd',
      '....dmmmmmmmmmmmmd',
      '....cammmmmmmmmmmac',
      '....cadmmmmmmmmdmac',
      '....ca..dmmmmmd..ac',
      '....ca..........ac',
      '....cc..........cc',
    ],
  },
  {
    id: 'hair_bob', label: '안쪽 C컬 단발', price: '5만원', note: '기존 상품 다듬기',
    pal: { base: '#7a3b22' },
    front: [
      '........dmmmmmmd',
      '......dmmlllllmmmd',
      '.....dmllhhhhllmmmd',
      '....dmlhhllllllmmmmd',
      '....dmlllmmmmmmmmmmd',
      '....dmmmmmmmmmmmmmmd',
      '....dmmmdmmmmdmmmmmd',
      '....dmmd.dmmd..dmmmd',
      '....dmd..........dmd',
      '....dml..........lmd',
      '....dml..........lmd',
      '....dml..........lmd',
      '....dmll........llmd',
      '.....dmld......dlmd',
      '......dd........dd',
    ],
    back: ['', '', '', '', '', '', '', '', '', '', '', '', '...DMMMMMMMMMMMMMMMMD', '....DMMMMMMMMMMMMMMD'],
  },
  {
    id: 'hair_rose', label: '로즈 골드 볼륨 웨이브', price: '48만원', note: '기존 로즈 브라운 보브 교체 · 끝 그라데이션',
    pal: { base: '#c2607e', tip: { from: 14, base: '#f2c48e' } },
    front: [
      '.......dmmmmmmmmd',
      '.....dmmllllllmmmmd',
      '....dmllhhhhllmmmmmd',
      '...dmllhhllllmmmmmmmd',
      '..dmmllllmmmmmmmmmmmmd',
      '..dmlllmmmmmmmmmmmmmmd',
      '..dmllmd.dmmmmmmmmmmmd',
      '..dmlmd...dmmmmmmlmmmd',
      '..dmlmd....ddmmmmlmmmd',
      '..dmlmd......dmmmlmmmd',
      '..dmlmd.........dlmmmd',
      '..dmlmd.........dlmmmd',
      '..dmllmd........dmllmd',
      '..dmlhmd........dmhlmd',
      '..dmllhd........dhllmd',
      '.dmllmhmd......dmhmllmd',
      '.dmlhlmd........dmlhlmd',
      '..dmmmd..........dmmmd',
      '...ddd............ddd',
    ],
    back: ['', '', '', '', '', '', '', '', '', '', '...DMMMMMMMMMMMMMMMMD', '...DMMMMMMMMMMMMMMMMD', '...DMMMMMMMMMMMMMMMMD', '...DMMMMMMMMMMMMMMMMD', '...DMMMMMMMMMMMMMMMMD', '...DMMMMMMMMMMMMMMMMD', '...DMMMMMMMMMMMMMMMMD'],
    acc: ['', '', '', '', '', '...gwg', '....w'],
  },
  {
    id: 'hair_idol', label: '아이돌 하이포니테일', price: '89만원', note: '신상 · 큰 리본',
    pal: { base: '#d0479a' },
    front: [
      '........dmmmmmmd',
      '......dmmlllllmmmd',
      '.....dmllhhhhllmmmd',
      '....dmllhhllllmmmmmd',
      '....dmlllmmmmmmmmmmd',
      '....dmmmmmmmmmmmmmmd',
      '....dmmmmmmmdmmmmmmd',
      '....dmmmmmd..dmmmmmd',
      '....dmmmd.....dmmmmd',
      '....dmd........dmmd',
      '....dm..........dmd',
      '....dm...........md',
      '....d............dd',
    ],
    back: [
      '.................DMMD',
      '................DMLLMD',
      '...............DMLHLMMD',
      '...............DMLLMMMMD',
      '................DMMMMLMD',
      '.................DMMMLMD',
      '..................DMMLMD',
      '..................DMMLMD',
      '..................DMLMMD',
      '..................DMLMMD',
      '.................DMLMMD',
      '.................DMLMMD',
      '.................DMLMD',
      '..................DMLMD',
      '..................DMMLD',
      '...................DMLD',
      '...................DMD',
      '....................D',
    ],
    acc: [
      '............rr...rr',
      '...........rRRr.rRRr',
      '...........rRwRgRwRr',
      '............rRRrRRr',
      '.............rr.rr',
    ],
  },
  {
    id: 'hair_cotton', label: '솜사탕 뽀글 펌', price: '72만원', note: '신상 · 컬 질감',
    pal: { base: '#f29ac0' },
    front: [
      '.......qqqqqqqqqq',
      '.....qqqqqqqqqqqqqq',
      '...qqqqqqqqqqqqqqqqqq',
      '..qqqqqqqqqqqqqqqqqqqq',
      '..qqqqqqqqqqqqqqqqqqqq',
      '.qqqqqqqqqqqqqqqqqqqqqq',
      '.qqqqqqqqqqqqqqqqqqqqqq',
      '.qqqqqqq.qqqq.qqqqqqqqq',
      '.qqqqqq..........qqqqqq',
      '.qqqqq............qqqqq',
      '.qqqqq............qqqqq',
      '.qqqqq............qqqqq',
      '.qqqqq............qqqqq',
      '..qqqq............qqqq',
      '..qqqq............qqqq',
      '...qqq............qqq',
      '....qq............qq',
    ],
    acc: ['', '', '', '', '', '', '...ywy'],
  },
  {
    id: 'hair_regent', label: '레드 볼륨 리젠트', price: '85만원', note: '신상 · 실버 브릿지 + 귀걸이',
    pal: { base: '#d03a48', alt: '#5a2f38', acc: { e: '#eef2fa', y: '#b9c2d4' } },
    front: [
      '..........dmmmmmd',
      '........dmmllllheemd',
      '......dmmllhhhlleymd',
      '.....dmllhhllleyymmd',
      '....dmmllllleymmmmdd',
      '....cdmmmmmeymmmmmmd',
      '....ccddmmmmmmmmmdcc',
      '....cc..dddmmmdd..cc',
      '....cc............cc',
      '....cc............cc',
      '.....c............c',
    ],
    acc: ['', '', '', '', '', '', '', '', '', '', '', '', '', '..................g'],
  },
  {
    id: 'hair_wolf', label: '사이버 투톤 울프컷', price: '110만원', note: '신상 · 반반 염색',
    pal: { base: '#3d6fe0', alt: '#eef2ff' },
    front: [
      '........dmmmaaab',
      '......dmmlllbbbbaa',
      '.....dmllhhlbbbbbba',
      '....dmllhhlmabbbbbaa',
      '....dmlllmmmaabbbbba',
      '...dmmmmmmmmaaaaaaaac',
      '...dmmdmmdmmcaacaacac',
      '...dmd.dmd.mc..caacac',
      '...dmd......c.....cac',
      '...dm..............ac',
      '...dmd............cac',
      '..dmmd............caac',
      '..dmd..............cac',
      '...dm..............ac',
      '....d..............c',
    ],
    back: [
      '', '', '', '', '', '', '', '', '', '', '', '', '', '',
      '...DMMMMMMMAAAAAAAAAC',
      '..DMMDMMMMMAAAAACAAAC',
      '..DMD.DMMMMAAAAC.CAC',
      '..DD...DMMMAAAC...CC',
      '........DMMAAC',
    ],
  },
  {
    id: 'hair_drill', label: '골든 드릴 트윈테일', price: '150만원', note: '신상 · 세로롤 + 리본',
    pal: { base: '#f2c14e', acc: { r: '#2c2433', R: '#5a4a6a' } },
    front: [
      '........dmmmmmmd',
      '......dmmlllllmmmd',
      '.....dmllhhhhllmmmd',
      '....dmlhhllllllmmmmd',
      '....dmlllmmmmmmmmmmd',
      '....dmmmmmmmmmmmmmmd',
      '....dmmmmmmmmmmmmmmd',
      '....dmmdmmmdmmdmmmmd',
      '....dmd.dmd..dmd.dmd',
      '....dm............md',
      '....dm............md',
      '.....d............d',
    ],
    backSym: [
      '', '', '', '', '',
      '...DMD',
      '..DMLMD',
      '..DLHLD',
      '..DMLMD',
      '.DMLHLD',
      '.DMMLMD',
      '.DDDMMD',
      '.DMLHLD',
      '.DMMLMD',
      '.DDDMMD',
      '..DLHLD',
      '..DMLMD',
      '..DDMMD',
      '..DLHLD',
      '..DMLMD',
      '...DDMD',
      '...DLHD',
      '...DMLD',
      '...DDMD',
      '....DLD',
      '....DMD',
      '.....D',
    ],
    sym: [
      '', '', '',
      '..rr.rr',
      '..rRgRr',
      '...r.r',
    ],
  },
  {
    id: 'hair_galaxy', label: '은하수 그라데이션 롱', price: '180만원', note: '신상 · 보라>민트 + 별핀',
    pal: { base: '#9a7ee6', tip: { from: 14, base: '#6fd8c8' } },
    front: [
      '........dmmmmmmd',
      '......dmmlllllmmmd',
      '.....dmllhhhhllmmmd',
      '....dmllhhllllmmmmmd',
      '...dmmlllmmmmmmmmmmmd',
      '...dmmmmmmmmmmmmmmmmd',
      '...dmmmmmmd.dmmmmmmmd',
      '...dmmmmd....dmmmmmmd',
      '...dmmd.......ddmmmmd',
      '...dmd..........dmmd',
      '...dml...........lmd',
      '..dmlm...........mlmd',
      '..dmml...........lmmd',
      '...dml...........lmd',
      '..dmlm...........mlmd',
      '..dmml...........lmmd',
      '...dd.............dd',
    ],
    back: [
      '', '', '', '',
      ...Array(12).fill('...DWWWWWWWWWWWWWWWWD'),
      '..DWWWWWWWWWWWWWWWWWWD',
      '.DWWWWWWWWWWWWWWWWWWWWD',
      '.DWWWWWWWWWWWWWWWWWWWWD',
      '.DWWWWWWWWWWWWWWWWWWWWD',
      '..DWWWWWWWWWWWWWWWWWWD',
      '..DWWWWWWWWWWWWWWWWWWD',
      '.DWWWWWWWWWWWWWWWWWWWWD',
      '.DWWWWWWWWWWWWWWWWWWWWD',
      '..DWWWD..........DWWWD',
      '..DWWD............DWWD',
      '...DD..............DD',
    ],
    acc: ['', '', '', '', '', '', '...y', '..yyy', '...y.y', '.....yy'],
  },
  {
    id: 'hair_royal', label: '로열 업스타일 티아라', price: '300만원', note: '최고가 · 티아라 + 진주 컬',
    pal: { base: '#c4bdf0', acc: { p: '#fff0f6' } },
    front: [
      '.........dmmmmd',
      '.......dmllhhllmd',
      '......dmlhhllllmmd',
      '......dmllllllmmmd',
      '.......ddmmmmmmdd',
      '.....dmmllllllmmmd',
      '....dmllhhllllmmmmmd',
      '....dmlhllmmmmmmmmmd',
      '....dmmmmmmmmmmmmmmd',
      '....dmmmd..dmmmmmmmd',
      '....dmd......dmmmmd',
      '....dm.........dmmd',
      '....dm...........md',
    ],
    sym: [
      '', '', '', '', '', '', '', '', '', '', '', '',
      '...dmd',
      '..dlhd',
      '..dmld',
      '...dmd',
      '..dlhd',
      '..dmld',
      '...dd',
      '...p',
    ],
    acc: [
      '', '',
      '.......p.p.p.p.p',
      '',
      '...........ee',
      '.......g..geeg..g',
      '......ggpggeeggpgg',
    ],
  },
];

// ---------------- 몸 프리셋 ----------------
const SKIN = { a: '#ffdcc2', b: '#f5cfae', c: '#e8b48f', d: '#c98e66' };
const office = (shirt: string, extra: Partial<Body> = {}): Body => ({ skin: SKIN.a, iris: '#6b4a3a', shirt, pants: '#3d4a66', shoes: '#2a2a33', ...extra });

// ---------------- 주변 인물 ----------------
interface Npc { label: string; note: string; hair: HairDef; body: Body }
const from = (grid: string[], n: number): string[] => grid.map((r, i) => (i < n ? '' : r));
const mk = (id: string, pal: HairPal, front: string[], extra: Partial<HairDef> = {}): HairDef => ({ id, label: id, pal, front, ...extra });

const CAP = (_color: string): string[] => [
  '', '',
  '......aaaaaaaaaa',
  '.....abbbbbaaaaaa',
  '....aaaaaaaaaaaaaa',
  '....cccccccccccccccccc',
];
const NPCS: { theme: string; bg?: keyof typeof BG_SRC; list: Npc[] }[] = [
  {
    theme: '공통 (주요 인물 리뉴얼)',
    list: [
      { label: '상사', note: '은발 7:3 + 안경', hair: mk('boss', { base: '#9a98a8' }, BASIC_M[0].front!), body: office('#4b4f66', { skin: SKIN.b, collar: true, tie: '#e04848', glasses: '#2a2a33', brows: '#6a6874', pants: '#33364a' }) },
      { label: '부하 직원', note: '애즈펌 + 사원증', hair: mk('sub', { base: '#3a2f2a' }, BASIC_M[1].front!), body: office('#7ed492', { lanyard: '#2f8a4a' }) },
      { label: '고객사 담당', note: '단정 단발 + 방문증', hair: mk('client', { base: '#3a2c4a' }, STORE[1].front!, { back: STORE[1].back }), body: office('#a77bdc', { skin: SKIN.b, collar: true, lapels: '#ffffff', iris: '#8a4fc0', pants: '#3b3350', item: 'clipboard' }) },
      { label: '배차 담당', note: '형광 조끼 + 캡', hair: mk('disp', { base: '#3b2f2a', alt: '#ff9b3d' }, from(BASIC_M[2].front!, 5), { acc: CAP('#ff9b3d') }), body: office('#6f7d99', { skin: SKIN.c, vest: '#ffe14d', item: 'clipboard' }) },
    ],
  },
  {
    theme: '기본 사무실', bg: 'default',
    list: [
      { label: '신입 인턴', note: '큰 안경 + 사원증', hair: mk('intern', { base: '#5a3a2a' }, from(BASIC_F[1].front!, 4), { back: undefined }), body: office('#ffffff', { glasses: '#c8913a', lanyard: '#ff9b3d', pants: '#5b6474', item: 'book' }) },
      { label: '택배 기사', note: '캡 + 상자', hair: mk('courier', { base: '#2b2530', alt: '#3b82c4' }, ['', '', '', '', '', '....dmmmmmmmmmmmmmmd', '....dd............dd', '....d..............d'], { acc: CAP('#3b82c4') }), body: office('#3b82c4', { skin: SKIN.c, item: 'box', pants: '#4a5468' }) },
      { label: '바리스타', note: '두건 + 앞치마', hair: mk('barista', { base: '#6b3f35', alt: '#2f8a6a' }, ['', '', '', '', '', '....dmmmmmmmmmmmmmmd', '....dmd.........dmmd', '....dm............md', '....dm............md'], { acc: ['', '', '......aaaaaaaaaa', '.....abbbbbbaaaaaa', '....aaaaaaaaaaaaaaa', '....cccccccccccccccc', '...................aa', '...................ca'] }), body: office('#f4f7fb', { apron: '#2f8a6a', item: 'coffee' }) },
    ],
  },
  {
    theme: '햇빛과 노을', bg: 'sunset',
    list: [
      { label: '퇴근길 러너', note: '헤어밴드 + 운동복', hair: mk('runner', { base: '#c25a2a', alt: '#ffffff' }, BASIC_M[2].front!, { acc: ['', '', '', '', '', '...aaaaaaaaaaaaaaaaa'] }), body: office('#ff8f5a', { skin: SKIN.c, stripes: '#ffd1a8', pants: '#3d4a66', shoes: '#f4f7fb' }) },
      { label: '꽃집 직원', note: '꽃핀 + 앞치마', hair: mk('florist', { base: '#b0703a' }, BASIC_F[0].front!, { back: BASIC_F[0].back, acc: ['', '', '', '', '...pyp', '...ppp'] }), body: office('#fff1d6', { apron: '#e88aa8', item: 'flower', iris: '#3f9a62' }) },
    ],
  },
  {
    theme: '마법의 밤', bg: 'magic',
    list: [
      { label: '견습 마법사', note: '고깔모자 + 로브', hair: mk('witch', { base: '#6a4ab0', alt: '#3a2a6a' }, from(BASIC_F[2].front!, 8), {
        back: BASIC_F[2].back,
        acc: ['..............cc', '............cacc', '..........caaayc', '........caaaaaac', '.......caaaaaaac', '..cccccccccccccccccccc', '.caaaaaaaaaaaaaaaaaaaac', '..cccccccccccccccccccc'],
      }), body: office('#4b3590', { robe: '#5b3fa8', iris: '#b48cff', item: 'wand', shoes: '#2c2433' }) },
      { label: '별빛 점성술사', note: '별 후드', hair: mk('astro', { base: '#e8e6f2', alt: '#2a3a7a' }, ['', '', '', '', '', '', '....dmmmmmmmmmmmmmmd', '....dmmd.......dmmmd', '....dm............md'], {
        sym: ['........cccc', '......caaaaa', '.....caayaaa', '....caaaaaaa', '....caaaaaya', '...caaccccc', ...Array(10).fill('...caac'), '....cac'],
      }), body: office('#2a3a7a', { robe: '#33478f', iris: '#7fe3ff', item: 'book', blush: '#c9a8ff' }) },
    ],
  },
  {
    theme: '크리스마스', bg: 'christmas',
    list: [
      { label: '산타 팀장', note: '산타모자 + 수염', hair: mk('santa', { base: '#e8e8ee', alt: '#d83a3a' }, ['', '', '', '', '', '', '....dmmmmmmmmmmmmmmd', '....dm............md', '....dm............md'], {
        acc: ['.................ww', '..............aaawww', '...........aaaaaaaa', '........aaaaaaaaaab', '......aaaaaaaaaaaaab', '....wwwwwwwwwwwwwwww', '....wwwwwwwwwwwwwwww'],
      }), body: office('#d83a3a', { skin: SKIN.b, beard: '#f4f4f8', buttons: '#ffd45c', pants: '#d83a3a', shoes: '#2c2433', item: 'gift', brows: '#ffffff' }) },
      { label: '루돌프 동료', note: '뿔 머리띠 + 목도리', hair: mk('rudolph', { base: '#7a4b38', acc: { r: '#8a5a3a', R: '#5a3a24' } }, BASIC_M[1].front!, {
        acc: ['..r.r..............r.r', '...rr..............rr', '....rR............Rr'],
      }), body: office('#3d7a4a', { scarf: '#e8484f', blush: '#ff7b7b' }) },
      { label: '눈꽃 니트', note: '방울 비니', hair: mk('knit', { base: '#d9a066', alt: '#f4f4f8' }, ['', '', '', '', '', '', '....dmmmmmmmmmmmmmmd', '....dmd.dmmmd.dmmmmd', '....dm............md', '....dml..........lmd', '....dml..........lmd', '....dd............dd'], {
        acc: ['..........www', '.........wwwww', '......rrrrrrrrrrrr', '.....rrwrrwrrwrrwrr', '....rrrrrrrrrrrrrrrr', '....aaaaaaaaaaaaaaaa', '....bbbbbbbbbbbbbbbb'],
      }), body: office('#f4f4f8', { stripes: '#e8484f', iris: '#4f7fe0', pants: '#5b6474' }) },
    ],
  },
];

// ---------------- 그리기 ----------------
const app = document.getElementById('app')!;

function section(title: string, note?: string): HTMLDivElement {
  const h = document.createElement('h2'); h.textContent = title; app.appendChild(h);
  if (note) { const p = document.createElement('p'); p.className = 'note'; p.textContent = note; app.appendChild(p); }
  const row = document.createElement('div'); row.className = 'row'; app.appendChild(row);
  return row;
}

function card(row: HTMLElement, label: string, sub: string, price: string | undefined, paint: (ctx: CanvasRenderingContext2D) => void, cls = ''): void {
  const c = document.createElement('div'); c.className = `card ${cls}`;
  const cv = document.createElement('canvas'); cv.width = 112; cv.height = 136;
  const ctx = cv.getContext('2d')!;
  for (let y = 0; y < cv.height; y += 28) for (let x = 0; x < cv.width; x += 28) { ctx.fillStyle = ((x + y) / 28) % 2 ? '#d2c0ad' : '#e8d7c5'; ctx.fillRect(x, y, 28, 28); }
  paint(ctx);
  c.appendChild(cv);
  c.insertAdjacentHTML('beforeend', `<b>${label}</b><span>${sub}</span>${price ? `<span class="price">${price}</span>` : ''}`);
  row.appendChild(c);
}

const S = 4;
const shadow = (ctx: CanvasRenderingContext2D, ox: number, oy: number, s: number): void => {
  ctx.fillStyle = 'rgba(35,29,26,0.35)'; ctx.fillRect(ox + 7 * s, oy + 30 * s, 10 * s, 2 * s); ctx.fillRect(ox + 6 * s, oy + 30 * s + s / 2, 12 * s, s);
};
function paintNew(ctx: CanvasRenderingContext2D, hair: HairDef, body: Body, s = S, ox = 8, oy = 4): void {
  shadow(ctx, ox, oy, s);
  drawPerson(hair, body).draw(ctx, ox, oy, s);
}

const BODY_M = office('#6f8fb8', { iris: '#4f6fa0', lanyard: '#c8913a', pants: '#3a404a' });
const BODY_F = office('#d9a0a8', { iris: '#7a5aa0', lanyard: '#c8913a', pants: '#4a4652' });

// 1) 실제 배경 위 비교 장면
const loadImg = (src: string): Promise<HTMLImageElement> => new Promise((ok) => { const im = new Image(); im.onload = () => ok(im); im.src = src; });
const bgs = Object.fromEntries(await Promise.all(Object.entries(BG_SRC).map(async ([k, v]) => [k, await loadImg(v)] as const))) as Record<keyof typeof BG_SRC, HTMLImageElement>;
/** 배경 PNG(2배 해상도)를 게임 좌표 (sx,sy)부터 w x h 만큼 잘라 s배로 그린다 */
function sceneCanvas(bg: HTMLImageElement, sx: number, sy: number, w: number, h: number, s: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const cv = document.createElement('canvas'); cv.className = 'scene'; cv.width = w * s; cv.height = h * s;
  const ctx = cv.getContext('2d')!; ctx.imageSmoothingEnabled = false;
  ctx.drawImage(bg, sx * 2, sy * 2, w * 2, h * 2, 0, 0, w * s, h * s);
  return [cv, ctx];
}
{
  const row = section('1. 실제 배경 위 비교 (새 기본 사무실)', '왼쪽 3명 = 지금(16x24), 오른쪽 = 새 시안(24x32, 회색 도시 사무실 톤). 근무 화면 1배를 3배로 확대했습니다.');
  const s = 3;
  const [cv, ctx] = sceneCanvas(bgs.default, 110, 66, 250, 72, s);
  const rose = lookWithOutfit(LOOKS.playerF, [{ id: 'hair_rose', slots: ['hair'], color: 0x99516b }]);
  drawCharFrame(ctx, LOOKS.playerM, 'down', 0, 4 * s, 36 * s, s);
  drawCharFrame(ctx, LOOKS.playerF, 'down', 0, 24 * s, 36 * s, s);
  drawCharFrame(ctx, rose, 'down', 0, 44 * s, 36 * s, s);
  const picks: [HairDef, Body][] = [[BASIC_M[0], BODY_M], [BASIC_F[0], BODY_F], [STORE[2], BODY_F], [STORE[7], BODY_F], [STORE[5], BODY_M], [STORE[3], BODY_F], [STORE[8], BODY_F], [STORE[9], BODY_F]];
  picks.forEach(([hd, b], i) => paintNew(ctx, hd, b, s, (72 + i * 21) * s, 30 * s));
  row.appendChild(cv);
}

// 2) 기본 머리
{
  const row = section('2. 기본 머리 (캐릭터 만들기에서 선택)', '지금은 성별마다 머리가 1개로 고정. 성별마다 3개 중 고르게 바꿉니다.');
  card(row, '지금 · 남', '짧은 머리', undefined, (ctx) => drawCharFrame(ctx, LOOKS.playerM, 'down', 0, 24, 10, 4), 'cur');
  for (const hd of BASIC_M) card(row, hd.label, hd.note ?? '', undefined, (ctx) => paintNew(ctx, hd, BODY_M));
  const row2 = document.createElement('div'); row2.className = 'row'; row2.style.marginTop = '10px'; app.appendChild(row2);
  card(row2, '지금 · 여', '긴 머리', undefined, (ctx) => drawCharFrame(ctx, LOOKS.playerF, 'down', 0, 24, 10, 4), 'cur');
  for (const hd of BASIC_F) card(row2, hd.label, hd.note ?? '', undefined, (ctx) => paintNew(ctx, hd, BODY_F));
}

// 3) 상점 머리
{
  const row = section('3. 상점 헤어', '점선 = 지금 48만원 로즈 브라운 보브. 가격·효과는 확정 후 밸런스에 맞춰 조정합니다.');
  const rose = lookWithOutfit(LOOKS.playerF, [{ id: 'hair_rose', slots: ['hair'], color: 0x99516b }]);
  card(row, '지금 로즈 브라운 보브', '색만 바뀐 단발', '48만원', (ctx) => drawCharFrame(ctx, rose, 'down', 0, 24, 10, 4), 'cur');
  STORE.forEach((hd, i) => card(row, hd.label, hd.note ?? '', hd.price, (ctx) => paintNew(ctx, hd, i % 3 === 0 && i !== 9 && i !== 3 ? BODY_M : BODY_F)));
}

// 4) 주변 인물
for (const [gi, g] of NPCS.entries()) {
  const row = section(`${gi === 0 ? '4. 인물 · ' : ''}${g.theme}`, gi === 0 ? '주요 인물은 새 해상도로 다시 그리고, 맵 테마마다 사무실을 오가는 주변 인물을 추가합니다.' : undefined);
  for (const n of g.list) card(row, n.label, n.note, undefined, (ctx) => paintNew(ctx, n.hair, n.body));
  if (g.bg) {
    const [cv, ctx] = sceneCanvas(bgs[g.bg], 230, 40, 150, 62, 3);
    g.list.forEach((n, i) => paintNew(ctx, n.hair, n.body, 3, (8 + i * 30) * 3, 24 * 3));
    paintNew(ctx, STORE[2], BODY_F, 3, (8 + g.list.length * 30) * 3, 24 * 3);
    cv.style.marginLeft = '10px'; row.appendChild(cv);
  }
}
