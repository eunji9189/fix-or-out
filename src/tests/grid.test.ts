import { describe, expect, it } from 'vitest';
import { OFFICE_MAP, OFFICE_START } from '../config/maps/office';
import { interactTarget, isSolid, parseMap, step } from '../systems/Grid';

const map = parseMap(OFFICE_MAP);

describe('Grid', () => {
  it('맵 크기는 30x17이고 시작 위치는 바닥이다', () => {
    expect(map.w).toBe(30);
    expect(map.h).toBe(17);
    expect(isSolid(map, OFFICE_START.x, OFFICE_START.y)).toBe(false);
  });
  it('한 번 누르면 정확히 한 칸 이동하고 방향이 바뀐다', () => {
    const r = step(map, { x: 14, y: 8 }, 'right');
    expect(r).toEqual({ pos: { x: 15, y: 8 }, facing: 'right', moved: true });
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
    expect(interactTarget(map, { x: 14, y: 1 }, 'up')?.tile).toBe('door');
  });
});
