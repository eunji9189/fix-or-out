import { describe, expect, it } from 'vitest';
import { GAME_HEIGHT, GAME_WIDTH } from '../config/constants';
import { OFFICE_CELL_SIZE, OFFICE_MAP, OFFICE_START } from '../config/maps/office';
import { applyUnlocks, interactTarget, isSolid, parseMap, step } from '../systems/Grid';
import { neighborsOf } from '../systems/Pathfinding';

const map = parseMap(OFFICE_MAP);

describe('Grid', () => {
  it('20픽셀 이동 칸으로 구성하고 시작 위치는 바닥이다', () => {
    expect(OFFICE_CELL_SIZE).toBe(20);
    expect(map.w * OFFICE_CELL_SIZE).toBe(GAME_WIDTH);
    expect(map.h * OFFICE_CELL_SIZE).toBeLessThanOrEqual(GAME_HEIGHT);
    expect(isSolid(map, OFFICE_START.x, OFFICE_START.y)).toBe(false);
  });
  it('한 번 누르면 정확히 한 칸 이동하고 방향이 바뀐다', () => {
    const r = step(map, OFFICE_START, 'right');
    expect(r).toEqual({ pos: { ...OFFICE_START, x: OFFICE_START.x + 1 }, facing: 'right', moved: true });
  });
  it('벽/시설에는 못 들어가고 방향만 바뀐다', () => {
    const wall = step(map, { x: 1, y: 1 }, 'up');
    expect(wall).toEqual({ pos: { x: 1, y: 1 }, facing: 'up', moved: false });
    const pc = step(map, { x: 8, y: 3 }, 'up'); // (8,2)=PC
    expect(pc.moved).toBe(false);
  });
  it('맵 밖은 통과 불가', () => {
    expect(isSolid(map, -1, 0)).toBe(true);
    expect(isSolid(map, 0, 99)).toBe(true);
  });
  it('인접 칸 + 바라보는 방향의 시설만 상호작용 대상', () => {
    expect(interactTarget(map, { x: 8, y: 3 }, 'up')?.tile).toBe('pc');
    expect(interactTarget(map, { x: 8, y: 3 }, 'down')).toBeNull();
    expect(interactTarget(map, { x: 1, y: 1 }, 'up')).toBeNull(); // 벽은 대상 아님
    expect(interactTarget(map, { x: 12, y: 1 }, 'up')?.tile).toBe('door');
  });
  it('2x2 차량은 어느 방향에서 사용해도 하나의 시험 시설이다', () => {
    const car = { x: 7, y: 9, tile: 'car' };
    expect(interactTarget(map, { x: 8, y: 8 }, 'down')).toEqual(car);
    expect(interactTarget(map, { x: 6, y: 10 }, 'right')).toEqual(car);
    expect(interactTarget(map, { x: 9, y: 10 }, 'left')).toEqual(car);
    expect(interactTarget(map, { x: 8, y: 11 }, 'up')).toEqual(car);
    expect(neighborsOf(map, car)).toHaveLength(8);
    expect(step(map, { x: 8, y: 11 }, 'up').moved).toBe(false);
  });
  it('잠긴 차량의 네 칸 모두 통과할 수 없고 사용할 수 없다', () => {
    const locked = applyUnlocks(map, { pc: 6, build: 3, car: 2 });
    expect([15, 16].every((x) => [9, 10].every((y) => isSolid(locked, x, y)))).toBe(true);
    expect(interactTarget(locked, { x: 16, y: 11 }, 'up')).toBeNull();
  });
});
