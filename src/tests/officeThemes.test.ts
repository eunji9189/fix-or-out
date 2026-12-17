import { describe, expect, it } from 'vitest';
import { officeMapForStaff } from '../config/maps/office';
import { OFFICE_THEMES } from '../config/officeThemes';
import { newGameState } from '../core/GameState';
import { parseMap } from '../systems/Grid';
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
      expect(map.tiles[2][21]).toBe('boss_desk');
      expect(map.tiles[4][2]).toBe('coffee');
      expect(map.vehicleAnchors.size).toBe(12);
    }
  });
});
