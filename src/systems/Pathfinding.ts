import type { Facing } from '../config/assets';
import { DELTA, VEHICLE_SIZE, isSolid, vehicleAnchorAt, type GridMap, type Vec } from './Grid';

const DIRS: Facing[] = ['up', 'down', 'left', 'right'];

/**
 * 4방향 BFS 최단 경로 (맵이 작아서 A*까지 필요 없다).
 * @returns 시작 칸을 제외한 경로. 이미 목표에 있으면 [], 갈 수 없으면 null.
 */
export function findPath(map: GridMap, from: Vec, goals: readonly Vec[], blocked?: (x: number, y: number) => boolean): Vec[] | null {
  const key = (x: number, y: number): number => y * map.w + x;
  const goalSet = new Set(goals.map((g) => key(g.x, g.y)));
  if (goalSet.has(key(from.x, from.y))) return [];
  const prev = new Map<number, number>();
  prev.set(key(from.x, from.y), -1);
  const queue: Vec[] = [from];
  for (let i = 0; i < queue.length; i++) {
    const cur = queue[i];
    for (const d of DIRS) {
      const nx = cur.x + DELTA[d].x;
      const ny = cur.y + DELTA[d].y;
      const k = key(nx, ny);
      if (prev.has(k) || isSolid(map, nx, ny) || blocked?.(nx, ny)) continue;
      prev.set(k, key(cur.x, cur.y));
      if (goalSet.has(k)) {
        const path: Vec[] = [];
        for (let c = k; c !== -1; c = prev.get(c)!) path.push({ x: c % map.w, y: Math.floor(c / map.w) });
        path.pop(); // 시작 칸 제거
        return path.reverse();
      }
      queue.push({ x: nx, y: ny });
    }
  }
  return null;
}

/** 대상과 맞닿은 이동 가능 칸 (차량은 2x2 외곽 전체). */
export function neighborsOf(map: GridMap, b: Vec): Vec[] {
  const anchor = vehicleAnchorAt(map, b.x, b.y);
  const { x, y } = anchor ?? b;
  const size = anchor ? VEHICLE_SIZE : 1;
  const neighbors: Vec[] = [];
  for (let i = 0; i < size; i++) {
    neighbors.push({ x: x + i, y: y - 1 }, { x: x + i, y: y + size }, { x: x - 1, y: y + i }, { x: x + size, y: y + i });
  }
  return neighbors.filter((p) => !isSolid(map, p.x, p.y));
}
