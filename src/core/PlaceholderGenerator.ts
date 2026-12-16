import Phaser from 'phaser';
import {
  FACINGS, ICON_COLORS, ICON_NAMES, ICONS, SPRITES, TILESETS, TILE_NAMES, WALK_FRAMES,
  charFrame, type Facing, type SpriteAsset, type TileName,
} from '../config/assets';
import { CHAR_H, CHAR_W, ICON_SIZE, TILE_SIZE } from '../config/constants';
import { drawText, textWidth, GLYPH_H } from './PixelFont';

const hex = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;

const TILE_STYLE: Record<TileName, { bg: string; label: string }> = {
  floor: { bg: '#e8e1d4', label: '' },
  wall: { bg: '#8b8fa3', label: '' },
  pc: { bg: '#3b82f6', label: 'PC' },
  build: { bg: '#f97316', label: 'BLD' },
  car: { bg: '#9ca3af', label: 'CAR' },
  inbox: { bg: '#eab308', label: 'BOX' },
  coffee: { bg: '#92400e', label: 'COF' },
  boss_desk: { bg: '#b91c1c', label: 'BOSS' },
  door: { bg: '#14b8a6', label: 'DOOR' },
  sub_desk: { bg: '#15803d', label: 'SUB' },
};

function drawTileset(scene: Phaser.Scene, key: string): void {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, TILE_NAMES.length * TILE_SIZE, TILE_SIZE);
  if (!tex) return;
  const ctx = tex.getContext();
  TILE_NAMES.forEach((name, i) => {
    const x = i * TILE_SIZE;
    const st = TILE_STYLE[name];
    ctx.fillStyle = st.bg;
    ctx.fillRect(x, 0, TILE_SIZE, TILE_SIZE);
    ctx.fillStyle = 'rgba(0,0,0,0.18)'; // 타일 경계선
    ctx.fillRect(x, 0, TILE_SIZE, 1);
    ctx.fillRect(x, 0, 1, TILE_SIZE);
    if (st.label) {
      const w = textWidth(st.label);
      drawText(ctx, st.label, x + Math.floor((TILE_SIZE - w) / 2), Math.floor((TILE_SIZE - GLYPH_H) / 2));
    }
    tex.add(i, 0, x, 0, TILE_SIZE, TILE_SIZE);
  });
  tex.refresh();
}

function drawCharacter(scene: Phaser.Scene, asset: SpriteAsset): void {
  if (scene.textures.exists(asset.key)) return;
  const cols = WALK_FRAMES;
  const tex = scene.textures.createCanvas(asset.key, cols * CHAR_W, FACINGS.length * CHAR_H);
  if (!tex) return;
  const ctx = tex.getContext();
  const body = hex(asset.color);
  FACINGS.forEach((facing, row) => {
    for (let f = 0; f < cols; f++) {
      const ox = f * CHAR_W;
      const oy = row * CHAR_H;
      const bob = f === 1 ? 1 : f === 2 ? -1 : 0; // 걷기 느낌의 위아래 흔들림
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; // 그림자
      ctx.fillRect(ox + 3, oy + CHAR_H - 2, CHAR_W - 6, 2);
      ctx.fillStyle = body;
      ctx.fillRect(ox + 2, oy + 2 + (bob > 0 ? 1 : 0), CHAR_W - 4, CHAR_H - 5);
      ctx.fillStyle = '#ffe0bd'; // 머리 영역
      ctx.fillRect(ox + 3, oy + 2 + (bob > 0 ? 1 : 0), CHAR_W - 6, 8);
      drawFacingMark(ctx, facing, ox, oy);
      tex.add(charFrame(facing, f), 0, ox, oy, CHAR_W, CHAR_H);
    }
  });
  tex.refresh();
}

/** 바라보는 방향을 알려주는 흰색 삼각형 */
function drawFacingMark(ctx: CanvasRenderingContext2D, facing: Facing, ox: number, oy: number): void {
  ctx.fillStyle = '#ffffff';
  const cx = ox + CHAR_W / 2;
  const cy = oy + 14;
  const px = (x: number, y: number): void => ctx.fillRect(x, y, 1, 1);
  if (facing === 'down') { ctx.fillRect(cx - 2, cy, 5, 1); ctx.fillRect(cx - 1, cy + 1, 3, 1); px(cx, cy + 2); }
  else if (facing === 'up') { ctx.fillRect(cx - 2, cy + 2, 5, 1); ctx.fillRect(cx - 1, cy + 1, 3, 1); px(cx, cy); }
  else if (facing === 'left') { ctx.fillRect(cx - 4, cy + 1, 1, 1); ctx.fillRect(cx - 3, cy, 1, 3); ctx.fillRect(cx - 2, cy - 1, 1, 5); }
  else { ctx.fillRect(cx + 3, cy + 1, 1, 1); ctx.fillRect(cx + 2, cy, 1, 3); ctx.fillRect(cx + 1, cy - 1, 1, 5); }
}

function drawIcons(scene: Phaser.Scene): void {
  const key = ICONS.key;
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, ICON_NAMES.length * ICON_SIZE, ICON_SIZE);
  if (!tex) return;
  const ctx = tex.getContext();
  ICON_NAMES.forEach((name, i) => {
    const x = i * ICON_SIZE;
    ctx.fillStyle = hex(ICON_COLORS[name]);
    ctx.fillRect(x, 0, ICON_SIZE, ICON_SIZE);
    drawText(ctx, name.slice(0, 2), x, 1); // 8x8 안에는 앞 2글자만 들어간다
    tex.add(i, 0, x, 0, ICON_SIZE, ICON_SIZE);
  });
  tex.refresh();
}

/** src가 null인 모든 에셋을 코드로 생성한다. src가 채워지면 BootScene이 PNG를 로드하므로 건너뛴다. */
export function generatePlaceholders(scene: Phaser.Scene): void {
  for (const t of Object.values(TILESETS)) if (!t.src) drawTileset(scene, t.key);
  for (const s of Object.values(SPRITES)) if (!s.src) drawCharacter(scene, s);
  if (!ICONS.src) drawIcons(scene);
}
