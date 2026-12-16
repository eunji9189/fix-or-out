import { TILE_NAMES, type Facing, type TileName } from '../config/assets';

export interface Vec { x: number; y: number }
export interface GridMap {
  w: number;
  h: number;
  tiles: TileName[][];
  vehicleAnchors: ReadonlyMap<number, Vec>;
}

export const VEHICLE_SIZE = 2;

export const DELTA: Record<Facing, Vec> = {
  up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 },
};

const CHAR_TO_TILE: Record<string, TileName> = {
  '.': 'floor', '#': 'wall', P: 'pc', B: 'build', C: 'coffee', I: 'inbox',
  S: 'boss_desk', U: 'sub_desk', D: 'door', V: 'car', g: 'garage',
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
  const vehicleAnchors = new Map<number, Vec>();
  const map = { w, h: rows.length, tiles, vehicleAnchors };
  for (let y = 0; y < map.h; y++) {
    for (let x = 0; x < w; x++) {
      if (tiles[y][x] !== 'car') continue;
      const anchor = { x, y };
      for (let dy = 0; dy < VEHICLE_SIZE; dy++) {
        for (let dx = 0; dx < VEHICLE_SIZE; dx++) {
          const cell = tiles[y + dy]?.[x + dx];
          if (cell !== (dx === 0 && dy === 0 ? 'car' : 'garage') || vehicleAnchorAt(map, x + dx, y + dy)) {
            throw new Error(`vehicle at ${x},${y} needs a clear ${VEHICLE_SIZE}x${VEHICLE_SIZE} garage space`);
          }
          vehicleAnchors.set((y + dy) * w + x + dx, anchor);
        }
      }
    }
  }
  return map;
}

/** 차량이 차지한 어느 칸에서나 같은 시설 위치를 반환한다. */
export function vehicleAnchorAt(map: GridMap, x: number, y: number): Vec | undefined {
  if (x < 0 || x >= map.w || y < 0 || y >= map.h) return undefined;
  return map.vehicleAnchors.get(y * map.w + x);
}

/** 걸어 다닐 수 있는 바닥 (일반 바닥 + 차고지 바닥) */
export const isWalkable = (tile: TileName): boolean => tile === 'floor' || tile === 'garage';

/** 바닥 외 모든 칸(벽, 시설, 가구, 문, 잠긴 자리)은 통과 불가. 맵 밖도 통과 불가. */
export function isSolid(map: GridMap, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= map.w || y >= map.h) return true;
  return !!vehicleAnchorAt(map, x, y) || !isWalkable(map.tiles[y][x]);
}

/** 상호작용 가능한 타일 (바닥, 벽, 잠긴 자리 제외) */
export function isInteractable(tile: TileName): boolean {
  return !isWalkable(tile) && tile !== 'wall' && tile !== 'locked';
}

/** 직급에 따라 시설 수를 제한한다: 맵 읽는 순서(위 > 아래, 왼쪽 > 오른쪽)로 앞의 N개만 쓰고 나머지는 잠긴 자리가 된다. */
export function applyUnlocks(map: GridMap, counts: { pc: number; build: number; car: number; desk?: number }): GridMap {
  const left: Partial<Record<TileName, number>> = { pc: counts.pc, build: counts.build, car: counts.car };
  if (counts.desk !== undefined) left.sub_desk = counts.desk;
  const tiles = map.tiles.map((row) => row.map((t) => {
    const n = left[t];
    if (n === undefined) return t;
    if (n > 0) { left[t] = n - 1; return t; }
    return 'locked' as TileName;
  }));
  return { ...map, tiles };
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
  const anchor = vehicleAnchorAt(map, x, y) ?? { x, y };
  const tile = map.tiles[anchor.y][anchor.x];
  return isInteractable(tile) ? { ...anchor, tile } : null;
}

export const KNOWN_TILES: readonly TileName[] = TILE_NAMES;
