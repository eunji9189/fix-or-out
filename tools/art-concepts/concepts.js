// Fix or Out 그래픽 시안 3종 (M8). 캐릭터 16x24, 타일 16x16, 코드로 찍는 도트.
// 선택된 스타일은 src/core 쪽 생성기로 옮겨서 게임 텍스처로 쓴다.

class Px {
  constructor(w, h) { this.w = w; this.h = h; this.d = new Array(w * h).fill(null); }
  set(x, y, c) { if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y * this.w + x] = c; }
  get(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.d[y * this.w + x] : null; }
  rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c); }
  rrect(x, y, w, h, c, r = 1) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const dx = Math.min(i, w - 1 - i), dy = Math.min(j, h - 1 - j);
      if (dx + dy < r) continue;
      this.set(x + i, y + j, c);
    }
  }
  mirror() { const o = new Px(this.w, this.h); for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) o.set(this.w - 1 - x, y, this.get(x, y)); return o; }
  outline(fn) {
    const add = [];
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (this.get(x, y)) continue;
      const n = [this.get(x - 1, y), this.get(x + 1, y), this.get(x, y - 1), this.get(x, y + 1)].find(Boolean);
      if (n) add.push([x, y, fn(n)]);
    }
    for (const [x, y, c] of add) this.set(x, y, c);
  }
  draw(ctx, ox, oy, s = 1) {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const c = this.get(x, y); if (!c) continue;
      ctx.fillStyle = c; ctx.fillRect(ox + x * s, oy + y * s, s, s);
    }
  }
}

const shade = (hex, k) => {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)));
  return '#' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(f).map((v) => v.toString(16).padStart(2, '0')).join('');
};

// ---------------- 스타일 정의 ----------------
const STYLES = {
  A: {
    name: '파스텔 SD',
    outline: (c) => shade(c, -0.55), // 부위별로 진한 같은 계열 외곽선
    blush: '#f7a8a8', eye: '#3b2a33', mouth: null, headW: 12, eyeH: 2, shadow: 'rgba(80,50,60,0.22)',
    tile: {
      floor: '#f6e2c0', floorLine: '#e6c99c', floorJoint: '#dcbb8a',
      wallFace: '#fff4e0', wallTrim: '#c9b1e8', wallBase: '#a98bd6', wallTop: '#8e79b8',
      desk: '#eebd8a', deskEdge: '#c98f5a', deskLeg: '#a8703f',
      mon: '#6b7aa6', screen: '#9fdcff', screenHi: '#e3f6ff',
      build: '#ffb070', buildDark: '#e07a32', led: '#7ee08a',
      car: '#c6d3e6', carDark: '#8b9bb8', glass: '#aee3ff',
      inbox: '#ffd56b', paper: '#ffffff', coffee: '#9a6650', coffeeDark: '#6e4535', red: '#ff6b6b',
      sub: '#cde8a8', subDark: '#98c26c', boss: '#b9774a', bossDark: '#86502b', gold: '#ffd56b',
      door: '#9fd8c9', doorDark: '#5fae9b', garage: '#d2d5dc', garageSpeck: '#bfc3cc', hazard: '#ffd23f',
      plant: '#7cc66d', pot: '#d98b6a', tileOutline: null,
    },
  },
  B: {
    name: '레트로 아케이드',
    outline: () => '#1b1325', // 검정 굵은 외곽선, 진한 채도
    blush: null, eye: '#1b1325', mouth: '#c0634f', headW: 12, eyeH: 2, eyeHi: true, shadow: 'rgba(0,0,0,0.35)',
    tile: {
      floor: '#e3e7ef', floor2: '#c5cddc', floorLine: null,
      wallFace: '#5a6fd6', wallTrim: '#8ea0ff', wallBase: '#2c3a8c', wallTop: '#22284f',
      desk: '#d9864a', deskEdge: '#9b4f22', deskLeg: '#5c2c12',
      mon: '#2b2d42', screen: '#3fa9ff', screenHi: '#bfe6ff',
      build: '#ff8a1f', buildDark: '#b34d00', led: '#39ff6a',
      car: '#a7b0bf', carDark: '#5d6677', glass: '#5fd2ff',
      inbox: '#ffcc1f', paper: '#ffffff', coffee: '#6b3a26', coffeeDark: '#3a1d12', red: '#ff3b3b',
      sub: '#3fc55a', subDark: '#1f7a33', boss: '#8b2f2f', bossDark: '#561818', gold: '#ffd23f',
      door: '#21b5a5', doorDark: '#0f6b61', garage: '#7c8494', garageSpeck: '#6a7180', hazard: '#ffd400',
      plant: '#2fb84d', pot: '#c2552c', tileOutline: '#1b1325',
    },
  },
  C: {
    name: '쿨톤 미니멀',
    outline: null, // 외곽선 없이 면과 음영만
    blush: null, eye: '#2a3242', mouth: null, headW: 10, eyeH: 1, shadow: 'rgba(30,45,70,0.18)',
    tile: {
      floor: '#d5dce6', floor2: '#cdd5e0', floorLine: null,
      wallFace: '#f4f7fb', wallTrim: '#bfe3f2', wallBase: '#9aa7b8', wallTop: '#5d6b80',
      desk: '#fbfcfe', deskEdge: '#c9d1dc', deskLeg: '#9aa6b5',
      mon: '#2d3644', screen: '#4f9dff', screenHi: '#a9cdff',
      build: '#ff9b52', buildDark: '#d9702b', led: '#6fe3a0',
      car: '#e9edf3', carDark: '#a7b1bf', glass: '#7fc4e8',
      inbox: '#f5c84c', paper: '#ffffff', coffee: '#4a4f5c', coffeeDark: '#30343d', red: '#ff6a5c',
      sub: '#eaf6e3', subDark: '#9fcf8a', boss: '#6b5a4e', bossDark: '#4b3f37', gold: '#e8c25a',
      door: '#8fd0c7', doorDark: '#5ba79c', garage: '#b8bfca', garageSpeck: '#aeb5c1', hazard: '#f5c84c',
      plant: '#5fb87a', pot: '#e9edf3', tileOutline: null,
    },
  },
};

// ---------------- 캐릭터 ----------------
const CHARS = {
  playerM: { label: '플레이어(남)', skin: '#ffd9b8', hair: '#4a3530', hairStyle: 'short', shirt: '#6fa8ff', accent: '#2d4fa8', pants: '#3d4a66', shoes: '#2a2a33', badge: true },
  playerF: { label: '플레이어(여)', skin: '#ffdcc2', hair: '#6b3f35', hairStyle: 'long', shirt: '#ff9ec7', accent: '#ffffff', pants: '#4a4466', shoes: '#3a2a35', badge: true },
  boss: { label: '상사', skin: '#f2c9a5', hair: '#8a8a94', hairStyle: 'side', shirt: '#4b4f66', accent: '#e04848', pants: '#33364a', shoes: '#1f1f26', glasses: true, collar: true },
  sub: { label: '부하', skin: '#ffd9b8', hair: '#2f2a2a', hairStyle: 'bowl', shirt: '#7ed492', accent: '#2f8a4a', pants: '#475066', shoes: '#2a2a33', badge: true },
  client: { label: '고객사', skin: '#f5cfae', hair: '#3a2c4a', hairStyle: 'short', shirt: '#a77bdc', accent: '#ffffff', pants: '#3b3350', shoes: '#26202e', visitor: true, collar: true },
};

/** facing: down|left|up (right는 left 좌우반전), frame 0..2 */
function drawChar(spec, st, facing, frame) {
  const flip = facing === 'right';
  const f = flip ? 'left' : facing;
  const px = new Px(16, 24);
  const small = st.headW === 10;
  const hx = small ? 3 : 2, hw = st.headW;
  const hy = small ? 2 : 1, hh = small ? 9 : 11;
  const bob = frame === 0 ? 0 : 1;
  const top = hy + bob;
  const bodyTop = hy + hh + bob;
  const shirtD = shade(spec.shirt, -0.18);
  const skinD = shade(spec.skin, -0.12);

  // 다리
  const legY = small ? 18 : 17;
  const legH = 21 - legY;
  if (f === 'down' || f === 'up') {
    const lUp = frame === 1 ? 1 : 0, rUp = frame === 2 ? 1 : 0;
    px.rect(5, legY, 3, legH - lUp, spec.pants); px.rect(8, legY, 3, legH - rUp, spec.pants);
    px.rect(5, 21 - lUp, 3, 1, spec.shoes); px.rect(8, 21 - rUp, 3, 1, spec.shoes);
    if (st.outline) px.rect(8, legY + 1, 0, 0, null);
  } else {
    if (frame === 0) { px.rect(6, legY, 4, legH, spec.pants); px.rect(5, 21, 5, 1, spec.shoes); }
    else { const s = frame === 1 ? 1 : -1; px.rect(6 - s, legY, 2, legH, spec.pants); px.rect(8 + s, legY, 2, legH, shade(spec.pants, -0.15)); px.rect(5 - s, 21, 3, 1, spec.shoes); px.rect(8 + s, 21, 3, 1, shade(spec.shoes, 0.1)); }
  }

  // 몸통
  const tw = f === 'down' || f === 'up' ? 8 : 6;
  const tx = f === 'down' || f === 'up' ? 4 : 5;
  px.rrect(tx, bodyTop, tw, legY - bodyTop + 1, spec.shirt, 1);
  if (st === STYLES.C) px.rect(tx + tw - 2, bodyTop + 1, 2, legY - bodyTop - 1, shirtD); // 면 음영
  if (f === 'down') {
    const swingL = frame === 1 ? 1 : 0, swingR = frame === 2 ? 1 : 0;
    px.rect(3, bodyTop + 1, 1, 4 - swingL, spec.shirt); px.rect(3, bodyTop + 5 - swingL, 1, 1, spec.skin);
    px.rect(12, bodyTop + 1, 1, 4 - swingR, spec.shirt); px.rect(12, bodyTop + 5 - swingR, 1, 1, spec.skin);
    if (spec.collar) { px.set(7, bodyTop, '#ffffff'); px.set(8, bodyTop, '#ffffff'); }
    if (spec.collar && !spec.visitor) px.rect(7, bodyTop + 1, 2, 4, spec.accent); // 넥타이
    if (spec.badge) { px.set(6, bodyTop, spec.accent); px.set(9, bodyTop, spec.accent); px.set(6, bodyTop + 1, spec.accent); px.set(9, bodyTop + 1, spec.accent); px.rect(7, bodyTop + 2, 2, 2, '#ffffff'); px.set(7, bodyTop + 3, spec.accent); }
    if (spec.visitor) px.rect(9, bodyTop + 2, 2, 2, '#ffe14d');
  } else if (f === 'up') {
    px.rect(3, bodyTop + 1, 1, 4, spec.shirt); px.rect(12, bodyTop + 1, 1, 4, spec.shirt);
    px.set(3, bodyTop + 5, spec.skin); px.set(12, bodyTop + 5, spec.skin);
  } else {
    const sw = frame === 0 ? 0 : frame === 1 ? -1 : 1;
    px.rect(7 + sw, bodyTop + 1, 2, 4, shirtD); px.rect(7 + sw, bodyTop + 5, 2, 1, spec.skin);
    if (spec.badge || spec.collar) px.set(5, bodyTop, spec.collar ? '#ffffff' : spec.accent);
  }

  // 머리
  px.rrect(hx, top, hw, hh, spec.hair, 2);
  const L = hx, R = hx + hw - 1;
  if (f === 'down') {
    const fy = top + (small ? 3 : 4);
    px.rect(L + 1, fy + 1, hw - 2, hh - (fy - top) - 2, spec.skin);
    px.rect(L + 2, top + hh - 1, hw - 4, 1, spec.skin);
    // 앞머리 모양
    if (spec.hairStyle === 'short' || spec.hairStyle === 'bowl') px.rect(L + 3, fy, hw - 6, 1, spec.skin);
    if (spec.hairStyle === 'side') { px.rect(L + 1, fy, hw - 5, 1, spec.skin); px.rect(L + 1, top + 2, 3, 1, spec.skin); }
    if (spec.hairStyle === 'bowl') px.rect(L + 1, fy + 1, hw - 2, 1, spec.hair);
    if (spec.hairStyle === 'long') { px.rect(L + 1, fy + 1, 1, hh - (fy - top) - 1, spec.hair); px.rect(R - 1, fy + 1, 1, hh - (fy - top) - 1, spec.hair); px.rect(L, top + hh - 1, 2, 4, spec.hair); px.rect(R - 1, top + hh - 1, 2, 4, spec.hair); px.rect(L + 4, fy, hw - 8, 1, spec.skin); }
    const ey = top + (small ? 5 : 7);
    const e1 = small ? L + 2 : L + 3, e2 = small ? R - 2 : R - 3;
    px.rect(e1, ey, 1, st.eyeH, st.eye); px.rect(e2, ey, 1, st.eyeH, st.eye);
    if (st.eyeHi) { px.set(e1 - 1, ey, st.eye); px.set(e2 + 1, ey, st.eye); px.set(e1 - 1, ey + 1, st.eye); px.set(e2 + 1, ey + 1, st.eye); px.set(e1, ey, '#ffffff'); px.set(e2 + 1, ey, '#ffffff'); }
    if (st.blush) { px.set(e1 - 1, ey + 2, st.blush); px.set(e2 + 1, ey + 2, st.blush); }
    if (st.mouth) { px.set(7, ey + 3, st.mouth); px.set(8, ey + 3, st.mouth); }
    if (spec.glasses) { const g = '#2a2a33'; px.rect(e1 - 1, ey - 1, 3, 1, g); px.rect(e2 - 1, ey - 1, 3, 1, g); px.set(e1 - 1, ey, g); px.set(e2 + 1, ey, g); px.rect(e1 + 2, ey, e2 - e1 - 3, 1, g); }
    if (st === STYLES.C) px.rect(L + 1, top + hh - 2, hw - 2, 1, skinD);
  } else if (f === 'left') {
    const fy = top + (small ? 3 : 4);
    px.rect(L + 1, fy + 1, Math.floor(hw / 2), hh - (fy - top) - 2, spec.skin);
    px.rect(L + 2, top + hh - 1, Math.floor(hw / 2) - 1, 1, spec.skin);
    if (spec.hairStyle !== 'side') px.rect(L + 1, fy, 2, 1, spec.skin);
    const ey = top + (small ? 5 : 7);
    px.rect(L + 2, ey, 1, st.eyeH, st.eye);
    if (st.eyeHi) { px.set(L + 3, ey, st.eye); px.set(L + 3, ey + 1, st.eye); px.set(L + 2, ey, '#ffffff'); }
    if (st.blush) px.set(L + 2, ey + 2, st.blush);
    if (spec.glasses) { px.rect(L + 1, ey - 1, 3, 1, '#2a2a33'); px.set(L + 4, ey, '#2a2a33'); }
    px.set(L + Math.floor(hw / 2) + 1, ey + 1, skinD); // 귀
    if (spec.hairStyle === 'long') px.rect(R - 3, top + hh - 1, 3, 4, spec.hair);
  } else {
    if (spec.hairStyle === 'long') px.rect(L + 1, top + hh - 1, hw - 2, 4, spec.hair);
    px.rect(L + 3, top + hh - 1, hw - 6, 1, skinD);
  }

  if (st.outline) px.outline(st.outline);
  return flip ? px.mirror() : px;
}

function drawCharWithShadow(ctx, spec, st, facing, frame, ox, oy, s) {
  ctx.fillStyle = st.shadow;
  ctx.fillRect(ox + 3 * s, oy + 22 * s, 10 * s, 2 * s);
  ctx.fillRect(ox + 2 * s, oy + 22 * s + s * 0.5, 12 * s, s);
  drawChar(spec, st, facing, frame).draw(ctx, ox, oy, s);
}

// ---------------- 타일 ----------------
function floorPx(t, st, x, y, garage) {
  const p = new Px(16, 16);
  if (garage) {
    p.rect(0, 0, 16, 16, t.garage);
    const sp = [[2, 3], [9, 1], [13, 7], [5, 11], [11, 13], [1, 14], [7, 6]];
    for (const [a, b] of sp) if ((a + x * 3 + b + y * 5) % 3) p.set(a, b, t.garageSpeck);
    if (st === STYLES.B) { p.rect(0, 15, 16, 1, shade(t.garage, -0.15)); p.rect(15, 0, 1, 16, shade(t.garage, -0.15)); }
    return p;
  }
  if (st === STYLES.A) { // 나무 마루
    p.rect(0, 0, 16, 16, t.floor);
    for (const r of [3, 7, 11, 15]) p.rect(0, r, 16, 1, t.floorLine);
    const off = (y % 2) * 5;
    for (let r = 0; r < 4; r++) p.set((off + r * 7 + 3) % 16, r * 4 + 1, t.floorJoint), p.set((off + r * 7 + 3) % 16, r * 4 + 2, t.floorJoint);
  } else if (st === STYLES.B) { // 체크 리놀륨
    p.rect(0, 0, 16, 16, t.floor);
    p.rect(0, 0, 8, 8, t.floor2); p.rect(8, 8, 8, 8, t.floor2);
  } else { // 카펫 타일
    p.rect(0, 0, 16, 16, (x + y) % 2 ? t.floor : t.floor2);
    for (let i = 0; i < 16; i += 4) for (let j = (i / 4) % 2 * 2; j < 16; j += 4) p.set(i + 1, j + 1, shade((x + y) % 2 ? t.floor : t.floor2, -0.04));
  }
  return p;
}

function deskBase(p, t, st, col) {
  const top = col || t.desk;
  p.rect(1, 6, 14, 6, top); p.rect(1, 12, 14, 2, t.deskEdge);
  p.rect(2, 14, 1, 2, t.deskLeg); p.rect(13, 14, 1, 2, t.deskLeg);
  if (st === STYLES.C) { p.rect(0, 14, 16, 2, null); p.rect(2, 14, 12, 1, 'rgba(30,45,70,0.14)'); p.rect(2, 14, 1, 2, t.deskLeg); p.rect(13, 14, 1, 2, t.deskLeg); }
}

function tilePx(name, st, nb) {
  const t = st.tile;
  const p = new Px(16, 16);
  switch (name) {
    case 'wall': {
      if (nb.faceDown) {
        p.rect(0, 0, 16, 3, t.wallTop);
        p.rect(0, 3, 16, 9, t.wallFace);
        p.rect(0, 11, 16, 1, t.wallTrim);
        p.rect(0, 12, 16, 4, t.wallBase);
        if (st === STYLES.C && nb.x % 3 === 1) { p.rect(3, 5, 10, 5, t.wallTrim); p.rect(3, 5, 10, 1, '#ffffff'); }
        if (st === STYLES.A && nb.x % 4 === 2) { p.rect(4, 4, 8, 6, '#bfe8ff'); p.rect(4, 4, 8, 1, '#ffffff'); p.rect(7, 4, 1, 6, '#ffffff'); p.rect(3, 10, 10, 1, t.wallTrim); }
        if (st === STYLES.B && nb.x % 4 === 2) { p.rect(5, 4, 6, 5, '#ffe14d'); p.rect(6, 5, 4, 1, '#1b1325'); p.rect(6, 7, 3, 1, '#1b1325'); }
      } else p.rect(0, 0, 16, 16, t.wallTop);
      break;
    }
    case 'door':
      p.rect(0, 0, 16, 3, t.wallTop); p.rect(0, 3, 16, 13, t.wallFace);
      p.rect(3, 3, 10, 13, t.door); p.rect(3, 3, 10, 1, t.doorDark); p.rect(3, 3, 1, 13, t.doorDark); p.rect(12, 3, 1, 13, t.doorDark); p.set(10, 10, t.gold); p.rect(5, 5, 6, 3, shade(t.door, 0.35));
      break;
    case 'pc':
      deskBase(p, t, st);
      p.rect(4, 1, 8, 7, t.mon); p.rect(5, 2, 6, 4, t.screen); p.rect(5, 2, 2, 1, t.screenHi); p.rect(7, 8, 2, 1, t.mon);
      p.rect(4, 10, 6, 1, shade(t.desk, -0.25)); p.set(11, 10, shade(t.desk, -0.3));
      break;
    case 'build':
      p.rect(2, 1, 12, 14, t.build); p.rect(2, 13, 12, 2, t.buildDark);
      p.rect(4, 3, 8, 2, t.buildDark); p.rect(4, 7, 8, 2, t.buildDark); p.rect(4, 11, 8, 1, t.buildDark);
      p.set(5, 3, t.led); p.set(7, 3, t.led); p.set(5, 7, t.red); p.set(7, 7, t.led); p.rect(10, 3, 1, 1, '#ffffff');
      break;
    case 'car':
      p.rect(2, 1, 12, 14, t.car); p.rect(1, 3, 1, 3, t.carDark); p.rect(14, 3, 1, 3, t.carDark); p.rect(1, 10, 1, 3, t.carDark); p.rect(14, 10, 1, 3, t.carDark);
      p.rect(4, 3, 8, 3, t.glass); p.rect(4, 10, 8, 2, t.glass); p.rect(4, 6, 8, 4, shade(t.car, -0.08));
      p.set(3, 1, '#fff6a8'); p.set(12, 1, '#fff6a8'); p.set(3, 14, t.red); p.set(12, 14, t.red);
      break;
    case 'inbox':
      deskBase(p, t, st);
      p.rect(3, 4, 10, 6, t.inbox); p.rect(3, 9, 10, 1, shade(t.inbox, -0.25));
      p.rect(4, 2, 7, 5, t.paper); p.rect(5, 3, 5, 1, '#c7cfdd'); p.rect(5, 5, 4, 1, '#c7cfdd');
      break;
    case 'coffee':
      p.rect(3, 2, 10, 12, t.coffee); p.rect(3, 13, 10, 2, t.coffeeDark);
      p.rect(5, 4, 6, 2, t.coffeeDark); p.set(6, 4, t.red); p.rect(6, 8, 4, 4, t.coffeeDark); p.rect(7, 10, 2, 2, '#ffffff');
      break;
    case 'sub_desk':
      deskBase(p, t, st);
      p.rect(1, 2, 14, 4, t.sub); p.rect(1, 2, 14, 1, t.subDark);
      p.rect(9, 6, 4, 3, t.mon); p.rect(10, 6, 2, 2, t.screen);
      break;
    case 'boss_desk':
      deskBase(p, t, st, t.boss); p.rect(1, 12, 14, 2, t.bossDark);
      p.rect(5, 8, 6, 2, t.gold); p.rect(6, 8, 4, 1, shade(t.gold, -0.3));
      p.rect(11, 4, 3, 3, t.plant); p.rect(12, 7, 1, 1, t.pot);
      break;
  }
  if (t.tileOutline && name !== 'wall' && name !== 'door') p.outline(() => t.tileOutline);
  return p;
}

// ---------------- 맵 미리보기 ----------------
const MAP = [
  '##############D###############',
  '#............................#',
  '#.II..P.P.P.P.P.P.B.B.B..S...#',
  '#............................#',
  '#............................#',
  '#.............U.U.U.U.U.U.U.U#',
  '#............................#',
  '#C................U.U.U.U.U.U#',
  '#............................#',
  '#............................#',
  '#gggggggggggggggggggggggggggg#',
  '#gggggggggggggggggggggggggggg#',
  '#gggggggVgggggVgggggVgggggggg#',
  '#gggggggggggggggggggggggggggg#',
];
const TILE = { '.': 'floor', '#': 'wall', P: 'pc', B: 'build', C: 'coffee', I: 'inbox', S: 'boss_desk', U: 'sub_desk', D: 'door', V: 'car', g: 'garage' };

function drawMap(ctx, st, cx0, cy0, cols, rows, s) {
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const mx = cx0 + x, my = cy0 + y;
    const name = TILE[MAP[my][mx]];
    const garage = my >= 10;
    const ox = x * 16 * s, oy = y * 16 * s;
    if (name !== 'wall' && name !== 'door') floorPx(st.tile, st, mx, my, garage).draw(ctx, ox, oy, s);
    if (garage && my === 10) { ctx.fillStyle = st.tile.hazard; for (let i = 0; i < 16; i += 4) ctx.fillRect(ox + i * s, oy, 2 * s, s); }
    if (name === 'floor' || name === 'garage') continue;
    const below = MAP[my + 1]?.[mx];
    tilePx(name, st, { faceDown: below && below !== '#', x: mx }).draw(ctx, ox, oy, s);
  }
}

function renderConcept(key, mount) {
  const st = STYLES[key];
  const S = 4;
  const order = ['playerM', 'playerF', 'boss', 'sub', 'client'];
  const lineup = document.createElement('canvas');
  lineup.width = 640; lineup.height = 24 * S + 8;
  const lc = lineup.getContext('2d');
  order.forEach((k, i) => drawCharWithShadow(lc, CHARS[k], st, 'down', 0, 8 + i * 72, 4, S));
  ['down', 'left', 'right', 'up'].forEach((f, i) => drawCharWithShadow(lc, CHARS.playerM, st, f, i === 0 ? 0 : 1, 392 + i * 62, 4, S));
  mount.appendChild(lineup);

  const map = document.createElement('canvas');
  const cols = 20, rows = 14, s = 2;
  map.width = cols * 16 * s; map.height = rows * 16 * s;
  const mc = map.getContext('2d');
  drawMap(mc, st, 0, 0, cols, rows, s);
  const at = (k, f, fr, tx, ty) => drawCharWithShadow(mc, CHARS[k], st, f, fr, tx * 16 * s, (ty * 16 - 8) * s, s);
  at('sub', 'down', 0, 14, 4.6); at('sub', 'down', 0, 16, 4.6); at('sub', 'down', 0, 18, 6.6);
  at('boss', 'left', 1, 11, 4); at('client', 'right', 2, 4, 8); at('playerM', 'up', 0, 9, 3); at('playerF', 'down', 1, 6, 6);
  mount.appendChild(map);
}

if (typeof window !== 'undefined') window.FixOrOutArt = { STYLES, CHARS, renderConcept, drawChar, tilePx, floorPx };
