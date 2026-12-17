import { describe, expect, it } from 'vitest';
import { CLIENT_POS, OFFICE_START, officeMapForStaff } from '../config/maps/office';
import { OFFICE_THEMES } from '../config/officeThemes';
import { newGameState } from '../core/GameState';
import { isInteractable, isSolid, parseMap } from '../systems/Grid';
import { buyAndSelectOfficeTheme } from '../systems/OfficeThemeSystem';
import { deserialize, serialize } from '../systems/SaveSystem';

describe('사무실 배경 테마', () => {
  it('개인 돈으로 한 번만 결제하고 선택을 저장한다', () => {
    const state = newGameState();
    const price = OFFICE_THEMES.find(({ id }) => id === 'sunset')!.price;
    const initialMoney = state.money;
    const teamBudget = state.teamBudget;
    expect(buyAndSelectOfficeTheme(state, 'sunset')).toBe(true);
    expect(state.money).toBe(initialMoney - price);
    expect(state.teamBudget).toBe(teamBudget);
    expect(deserialize(serialize(state))).toMatchObject({
      officeTheme: 'sunset', ownedOfficeThemes: ['sunset'],
    });
    expect(buyAndSelectOfficeTheme(state, 'default')).toBe(true);
    expect(buyAndSelectOfficeTheme(state, 'sunset')).toBe(true);
    expect(state.money).toBe(initialMoney - price);
  });

  it('잔액이 부족하면 기존 선택과 보유 목록을 유지한다', () => {
    const state = newGameState();
    state.money = 0;
    expect(buyAndSelectOfficeTheme(state, 'magic')).toBe(false);
    expect(state.officeTheme).toBe('default');
    expect(state.ownedOfficeThemes).toEqual([]);
  });

  it('기존 세이브와 보유하지 않은 선택 테마를 기본 테마로 불러온다', () => {
    const old = { day: 8, rank: 'SENIOR' };
    for (const state of [old, { ...old, officeTheme: 'magic', ownedOfficeThemes: ['bad-id'] }]) {
      expect(deserialize(JSON.stringify({ v: 1, state }))).toMatchObject({
        officeTheme: 'default', ownedOfficeThemes: [],
      });
    }
  });

  it('기본 8석부터 기존 최대 인원 12명까지 시설 좌표를 옮기지 않고 수용한다', () => {
    for (const staff of [0, 8, 9, 12]) {
      const map = parseMap(officeMapForStaff(staff));
      expect(map.tiles.flat().filter((tile) => tile === 'sub_desk')).toHaveLength(Math.max(8, staff));
      expect(map.tiles[3][21]).toBe('boss_desk');
      expect(map.tiles[7][3]).toBe('coffee');
      expect(map.vehicleAnchors.size).toBe(12);
    }
  });
});

describe('배경 그림에 맞춘 사무실 맵', () => {
  it('모든 시설이 시작 위치에서 걸어가 마주 볼 수 있는 칸을 가진다', () => {
    for (const staff of [0, 12]) {
      const map = parseMap(officeMapForStaff(staff));
      const seen = new Set<string>([`${OFFICE_START.x},${OFFICE_START.y}`]);
      const queue = [{ ...OFFICE_START }];
      while (queue.length) {
        const { x, y } = queue.pop()!;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const key = `${x + dx},${y + dy}`;
          if (seen.has(key) || isSolid(map, x + dx, y + dy)) continue;
          seen.add(key); queue.push({ x: x + dx, y: y + dy });
        }
      }
      map.tiles.forEach((row, y) => row.forEach((tile, x) => {
        if (!isInteractable(tile) && tile !== 'car') return;
        const reachable = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => seen.has(`${x + dx},${y + dy}`));
        expect(reachable, `${tile} (${x},${y})`).toBe(true);
      }));
      expect(seen.has(`${CLIENT_POS.x},${CLIENT_POS.y}`)).toBe(true);
    }
  });
});
