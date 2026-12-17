/** 코스튬 뽑기: 뽑기 전용 세트는 각각 GACHA_SPECIAL_RATE(희귀는 GACHA_RARE_RATE), 나머지 확률은 값싼 상점 아이템이 나눈다. */
import { GACHA_CHEAP_MAX_PRICE, GACHA_COST, GACHA_DUP_REFUND, GACHA_RARE_RATE, GACHA_SPECIAL_IDS, GACHA_SPECIAL_RATE } from '../config/gacha';
import { STORE_ITEMS, itemById, type Item } from '../config/items';
import type { GameState } from '../core/GameState';
import { RNG } from '../core/RNG';

export interface GachaEntry { item: Item; rate: number; special: boolean; rare: boolean }

export interface GachaResult {
  item: Item;
  special: boolean;
  duplicate: boolean; // 이미 가지고 있던 것
  refund: number; // 중복으로 돌려받은 돈
}

/** 뽑기 목록과 확률 (합계 1) */
export function gachaPool(): GachaEntry[] {
  const specials = GACHA_SPECIAL_IDS.map((id) => {
    const rare = id in GACHA_RARE_RATE;
    return { item: itemById(id), rate: rare ? GACHA_RARE_RATE[id] : GACHA_SPECIAL_RATE, special: true, rare };
  });
  const cheap = STORE_ITEMS.filter((it) => it.price <= GACHA_CHEAP_MAX_PRICE);
  const rest = Math.max(0, 1 - specials.reduce((a, e) => a + e.rate, 0));
  return [...specials, ...cheap.map((item) => ({ item, rate: rest / cheap.length, special: false, rare: false }))];
}

export function gachaBlockedReason(s: GameState): string | null {
  return s.money < GACHA_COST ? '돈이 부족합니다' : null;
}

/** 한 번 뽑는다. 개인 돈에서 비용을 빼고, 새 아이템은 보유 목록에 넣는다(착용은 하지 않음). */
export function pullGacha(s: GameState, rng: RNG = new RNG()): GachaResult {
  const why = gachaBlockedReason(s);
  if (why) throw new Error(why);
  const { item, special } = rng.pickWeighted(gachaPool(), (e) => e.rate);
  s.money -= GACHA_COST;
  const duplicate = s.owned.includes(item.id);
  const refund = duplicate ? GACHA_DUP_REFUND : 0;
  if (duplicate) s.money += refund;
  else s.owned.push(item.id);
  return { item, special, duplicate, refund };
}
