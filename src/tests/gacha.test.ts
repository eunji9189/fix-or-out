import { describe, expect, it } from 'vitest';
import { GACHA_CHEAP_MAX_PRICE, GACHA_COST, GACHA_DUP_REFUND, GACHA_RARE_RATE, GACHA_SPECIAL_IDS } from '../config/gacha';
import { STORE_ITEMS, itemById } from '../config/items';
import { newGameState } from '../core/GameState';
import { RNG } from '../core/RNG';
import { gachaBlockedReason, gachaPool, pullGacha } from '../systems/GachaSystem';
import { buyBlockedReason } from '../systems/WardrobeSystem';

describe('코스튬 뽑기', () => {
  it('희귀(산타걸, 클로이)는 5%로 맨 위, 나머지 특별 코스튬은 10%, 남는 40%는 값싼 상점 아이템이 나눈다', () => {
    const pool = gachaPool();
    const specials = pool.filter((e) => e.special);
    expect(specials.map((e) => e.item.id)).toEqual([...GACHA_SPECIAL_IDS]);
    expect(specials.slice(0, 2).map((e) => e.item.id)).toEqual(['gacha_santa', 'gacha_cloi']);
    for (const e of specials) {
      expect(e.rare).toBe(e.item.id in GACHA_RARE_RATE);
      expect(e.rate).toBeCloseTo(e.rare ? 0.05 : 0.1);
    }
    const cheap = pool.filter((e) => !e.special);
    expect(cheap.length).toBeGreaterThan(0);
    for (const e of cheap) expect(e.item.price).toBeLessThanOrEqual(GACHA_CHEAP_MAX_PRICE);
    expect(cheap.reduce((a, e) => a + e.rate, 0)).toBeCloseTo(0.4);
    expect(pool.reduce((a, e) => a + e.rate, 0)).toBeCloseTo(1);
  });

  it('뽑기 전용 코스튬은 상점에서 팔지 않는다', () => {
    for (const id of GACHA_SPECIAL_IDS) {
      expect(STORE_ITEMS.some((it) => it.id === id)).toBe(false);
      expect(buyBlockedReason({ ...newGameState(), money: 1e9 }, itemById(id))).toBe('코스튬 뽑기로만 얻을 수 있습니다');
    }
  });

  it('개인 돈에서 10만원을 내고 새 아이템을 보유 목록에 넣는다 (착용은 안 함)', () => {
    const s = newGameState();
    s.money = 300_000;
    const r = pullGacha(s, new RNG(1));
    expect(r.duplicate).toBe(false);
    expect(s.money).toBe(300_000 - GACHA_COST);
    expect(s.owned).toEqual([r.item.id]);
    expect(s.equipped).toEqual({});
  });

  it('이미 가진 것이 나오면 5만원을 돌려준다', () => {
    const s = newGameState();
    s.money = 1_000_000;
    const first = pullGacha(s, new RNG(7));
    s.money = 1_000_000;
    const again = pullGacha(s, new RNG(7));
    expect(again.item.id).toBe(first.item.id);
    expect(again.duplicate).toBe(true);
    expect(again.refund).toBe(GACHA_DUP_REFUND);
    expect(s.money).toBe(1_000_000 - GACHA_COST + GACHA_DUP_REFUND);
    expect(s.owned).toEqual([first.item.id]);
  });

  it('돈이 모자라면 뽑을 수 없다', () => {
    const s = newGameState();
    s.money = GACHA_COST - 1;
    expect(gachaBlockedReason(s)).toBe('돈이 부족합니다');
    expect(() => pullGacha(s)).toThrow();
    expect(s.money).toBe(GACHA_COST - 1);
  });

  it('많이 뽑으면 특별 코스튬 비율이 약 60%다', () => {
    const rng = new RNG(42);
    let special = 0;
    const n = 20_000;
    for (let i = 0; i < n; i++) if (rng.pickWeighted(gachaPool(), (e) => e.rate).special) special++;
    expect(special / n).toBeGreaterThan(0.57);
    expect(special / n).toBeLessThan(0.63);
  });
});
