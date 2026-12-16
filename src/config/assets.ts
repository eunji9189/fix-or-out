/**
 * 모든 그래픽 키/경로는 이 파일에서만 정의한다 (PLAN.md 12.0).
 * M8에서 도트 PNG가 준비되면 해당 항목의 `src`만 채우면 플레이스홀더 대신 로드된다.
 */
import { CHAR_H, CHAR_W, ICON_SIZE, TILE_SIZE } from './constants';

export type Facing = 'down' | 'left' | 'right' | 'up';
export const FACINGS: readonly Facing[] = ['down', 'left', 'right', 'up'];
export const WALK_FRAMES = 3;

/** 캐릭터 시트 프레임 이름: `${facing}_${0..2}` */
export const charFrame = (facing: Facing, n: number): string => `${facing}_${n}`;

// ---- 타일 ----
export const TILE_NAMES = [
  'floor', 'wall', 'pc', 'build', 'car', 'inbox', 'coffee', 'boss_desk', 'door', 'sub_desk', 'garage', 'locked',
  'wall_top', 'wall_window', // 벽 윗면(아래도 벽), 창문 달린 벽 정면 (OfficeScene이 위치로 골라 쓴다)
] as const;
export type TileName = (typeof TILE_NAMES)[number];
export const tileIndex = (n: TileName): number => TILE_NAMES.indexOf(n);

export interface TilesetAsset {
  key: string;
  src: string | null; // null = 플레이스홀더 생성
  tileW: number;
  tileH: number;
}
export const TILESETS: Record<'office' | 'garage' | 'meeting', TilesetAsset> = {
  office: { key: 'tiles_office', src: null, tileW: TILE_SIZE, tileH: TILE_SIZE },
  garage: { key: 'tiles_garage', src: null, tileW: TILE_SIZE, tileH: TILE_SIZE },
  meeting: { key: 'tiles_meeting', src: null, tileW: TILE_SIZE, tileH: TILE_SIZE },
};

// ---- 캐릭터 (4방향 x 걷기 3프레임) ----
export interface SpriteAsset {
  key: string;
  src: string | null;
  color: number; // 플레이스홀더 색
  frameW: number;
  frameH: number;
}
export const SPRITES: Record<'playerM' | 'playerF' | 'boss' | 'sub' | 'client', SpriteAsset> = {
  playerM: { key: 'player_m', src: null, color: 0x3b82f6, frameW: CHAR_W, frameH: CHAR_H }, // 남=파랑
  playerF: { key: 'player_f', src: null, color: 0xf472b6, frameW: CHAR_W, frameH: CHAR_H }, // 여=분홍
  boss: { key: 'npc_boss', src: null, color: 0xef4444, frameW: CHAR_W, frameH: CHAR_H }, // 상사=빨강
  client: { key: 'npc_client', src: null, color: 0xa855f7, frameW: CHAR_W, frameH: CHAR_H }, // 고객=보라
  sub: { key: 'npc_sub', src: null, color: 0x22c55e, frameW: CHAR_W, frameH: CHAR_H }, // 부하=초록
};

// ---- 업무 단계 아이콘 8x8 ----
export const ICON_NAMES = [
  'DOC', 'COD', 'TRN', 'VER', 'CMT', 'EDU', 'VID', 'FLS', 'TST', 'LOG',
] as const;
export type IconName = (typeof ICON_NAMES)[number];
/** 업무 블록 색 = 그 단계를 처리하는 장소 타일 색 (PC 파랑 / 빌드 주황 / 차량 회색). 처음 봐도 같은 색 장소로 가면 된다. */
export const ICON_COLORS: Record<IconName, number> = {
  DOC: 0x3b82f6, COD: 0x3b82f6, TRN: 0x3b82f6, VER: 0x3b82f6, CMT: 0x3b82f6, EDU: 0x3b82f6, VID: 0x3b82f6,
  FLS: 0xf97316, TST: 0x9ca3af, LOG: 0x9ca3af,
};
export const ICONS: { key: string; src: string | null; size: number } = {
  key: 'icons_task',
  src: null, // 도트 PNG 경로 (M8)
  size: ICON_SIZE,
};
export const iconIndex = (n: IconName): number => ICON_NAMES.indexOf(n);

/** 로드할 외부 이미지(src가 있는 것)가 없으면 전부 플레이스홀더. */
export const allAssetKeys = (): string[] => [
  ...Object.values(TILESETS).map((t) => t.key),
  ...Object.values(SPRITES).map((s) => s.key),
  ICONS.key,
];
