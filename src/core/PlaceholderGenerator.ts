import Phaser from 'phaser';
import {
  FACINGS, ICON_COLORS, ICON_NAMES, ICONS, SPRITES, TILESETS, TILE_NAMES, WALK_FRAMES,
  charFrame, type SpriteAsset,
} from '../config/assets';
import { CHAR_H, CHAR_W, ICON_SIZE, TILE_SIZE } from '../config/constants';
import { LOOKS, drawCharFrame, lookWithOutfit, playerLook, shade, tilePx, toHex, type CharLook, type OutfitItem } from './PixelArt';
import { drawLabel, labelWidth } from './Font';

/** 업무 단계 아이콘 한 글자 (문서/코딩/학습/검증/커밋/교육/화상/빌드/시험/로깅) */
const ICON_KO: Record<(typeof ICON_NAMES)[number], string> = {
  DOC: '문', COD: '코', TRN: '학', VER: '검', CMT: '밋', EDU: '교', VID: '화', FLS: '빌', TST: '시', LOG: '로',
};

/** SPRITES 키 → 도트 외형 */
const SPRITE_LOOKS: Record<string, CharLook> = {
  [SPRITES.playerM.key]: LOOKS.playerM,
  [SPRITES.playerF.key]: LOOKS.playerF,
  [SPRITES.boss.key]: LOOKS.boss,
  [SPRITES.sub.key]: LOOKS.sub,
  [SPRITES.client.key]: LOOKS.client,
};

function drawTileset(scene: Phaser.Scene, key: string): void {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, TILE_NAMES.length * TILE_SIZE, TILE_SIZE);
  if (!tex) return;
  const ctx = tex.getContext();
  TILE_NAMES.forEach((name, i) => {
    tilePx(name).draw(ctx, i * TILE_SIZE, 0);
    tex.add(i, 0, i * TILE_SIZE, 0, TILE_SIZE, TILE_SIZE);
  });
  tex.refresh();
}

/** 캐릭터 시트: 행 = 방향(down/left/right/up), 열 = 걷기 프레임. 프레임 이름은 charFrame() */
export function drawCharacterSheet(scene: Phaser.Scene, key: string, look: CharLook): void {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, WALK_FRAMES * CHAR_W, FACINGS.length * CHAR_H);
  if (!tex) return;
  const ctx = tex.getContext();
  FACINGS.forEach((facing, row) => {
    for (let f = 0; f < WALK_FRAMES; f++) {
      drawCharFrame(ctx, look, facing, f, f * CHAR_W, row * CHAR_H);
      tex.add(charFrame(facing, f), 0, f * CHAR_W, row * CHAR_H, CHAR_W, CHAR_H);
    }
  });
  tex.refresh();
}

function drawCharacter(scene: Phaser.Scene, asset: SpriteAsset): void {
  drawCharacterSheet(scene, asset.key, SPRITE_LOOKS[asset.key]);
}

/** 배차 담당 시트 키 (부하와 구분되는 형광 조끼) */
export function dispatcherSheetKey(scene: Phaser.Scene): string {
  const key = `${SPRITES.sub.key}__dispatcher`;
  drawCharacterSheet(scene, key, LOOKS.dispatcher);
  return key;
}

/** 기본 머리 + 코스튬을 반영한 플레이어 시트 키. 조합마다 한 번만 그리고, 기본 그대로면 기본 시트를 쓴다. */
export function playerSheetKey(scene: Phaser.Scene, gender: 'M' | 'F', baseHair: string, items: readonly OutfitItem[], ownHair = false): string {
  const base = gender === 'F' ? SPRITES.playerF : SPRITES.playerM;
  if (base.src) return base.key;
  const look = playerLook(gender, baseHair);
  const defaultHair = look.hairId === (gender === 'F' ? LOOKS.playerF : LOOKS.playerM).hairId;
  if (items.length === 0 && defaultHair) return base.key;
  const key = `${base.key}__${look.hairId}__${items.map((i) => i.id).sort().join('+')}${ownHair ? '__own' : ''}`;
  drawCharacterSheet(scene, key, lookWithOutfit(look, items, ownHair));
  return key;
}

/** 업무 단계 아이콘: 장소 색의 둥근 칸 + 한 글자 */
function drawIcons(scene: Phaser.Scene): void {
  const key = ICONS.key;
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, ICON_NAMES.length * ICON_SIZE, ICON_SIZE);
  if (!tex) return;
  const ctx = tex.getContext();
  ICON_NAMES.forEach((name, i) => {
    const x = i * ICON_SIZE;
    const c = toHex(ICON_COLORS[name]);
    ctx.fillStyle = c;
    ctx.fillRect(x + 1, 0, ICON_SIZE - 2, ICON_SIZE);
    ctx.fillRect(x, 1, ICON_SIZE, ICON_SIZE - 2);
    ctx.fillStyle = shade(c, -0.35);
    ctx.fillRect(x + 1, ICON_SIZE - 1, ICON_SIZE - 2, 1);
    drawLabel(ctx, ICON_KO[name], x + Math.floor((ICON_SIZE - labelWidth(ICON_KO[name], 7)) / 2), 0, '#ffffff', 7); // 8x8 안에는 한 글자
    tex.add(i, 0, x, 0, ICON_SIZE, ICON_SIZE);
  });
  tex.refresh();
}

/** src가 null인 모든 에셋을 코드(도트 생성기)로 만든다. src가 채워지면 BootScene이 PNG를 로드하므로 건너뛴다. */
export function generatePlaceholders(scene: Phaser.Scene): void {
  for (const t of Object.values(TILESETS)) if (!t.src) drawTileset(scene, t.key);
  for (const s of Object.values(SPRITES)) if (!s.src) drawCharacter(scene, s);
  if (!ICONS.src) drawIcons(scene);
}
