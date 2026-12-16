import { TILE_NAMES, type Facing, type TileName } from '../config/assets';

export interface Vec { x: number; y: number }
export interface GridMap { w: number; h: number; tiles: TileName[][] }

export const DELTA: Record<Facing, Vec> = {
  up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 },
};

const CHAR_TO_TILE: Record<string, TileName> = {
  '.': 'floor', '#': 'wall', P: 'pc', B: 'build', C: 'coffee', I: 'inbox',
  S: 'boss_desk', U: 'sub_desk', D: 'door', V: 'car',
};

export function parseMap(rows: readonly string[]): GridMap {
  const w = rows[0].length;
  const tiles = rows.map((r, y) => {
    if (r.length !== w) throw new Error(`map row ${y} length ${r.length} != ${w}`);
    return [...r].map((c) => {
      const t = CHAR_TO_TILE[c];
      if (!t) throw new Error(`unknown map char '${c}' at row ${y}`);
      return t;
    });
  });
  return { w, h: rows.length, tiles };
}

/** 바닥 외 모든 칸(벽, 시설, 가구, 문)은 통과 불가. 맵 밖도 통과 불가. */
export function isSolid(map: GridMap, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= map.w || y >= map.h) return true;
  return map.tiles[y][x] !== 'floor';
}

/** 상호작용 가능한 타일 (벽 제외) */
export function isInteractable(tile: TileName): boolean {
  return tile !== 'floor' && tile !== 'wall';
}

export interface StepResult { pos: Vec; facing: Facing; moved: boolean }

/** 방향키 한 번 = 방향 전환 + 막히지 않았다면 정확히 한 칸 이동 */
export function step(map: GridMap, pos: Vec, dir: Facing, blocked?: (x: number, y: number) => boolean): StepResult {
  const d = DELTA[dir];
  const nx = pos.x + d.x;
  const ny = pos.y + d.y;
  if (isSolid(map, nx, ny) || blocked?.(nx, ny)) return { pos, facing: dir, moved: false };
  return { pos: { x: nx, y: ny }, facing: dir, moved: true };
}

export interface Target { x: number; y: number; tile: TileName }

/** 인접 칸 + 바라보는 방향 기준의 상호작용 대상 (없으면 null) */
export function interactTarget(map: GridMap, pos: Vec, facing: Facing): Target | null {
  const d = DELTA[facing];
  const x = pos.x + d.x;
  const y = pos.y + d.y;
  if (x < 0 || y < 0 || x >= map.w || y >= map.h) return null;
  const tile = map.tiles[y][x];
  return isInteractable(tile) ? { x, y, tile } : null;
}

export const KNOWN_TILES: readonly TileName[] = TILE_NAMES;
