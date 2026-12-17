/** 코스튬 구매/착용과 효과 합산 (PLAN 12.3). 같은 종류 비율 효과는 합계 +15%까지만 적용된다. */
import { rankIndex } from '../config/balance';
import { EFFECT_CAP, ITEMS, MINUTE_EFFECTS, SLOTS, itemById, type EffectKind, type Effects, type Item, type Slot } from '../config/items';
import type { GameState } from '../core/GameState';

type Outfit = GameState['equipped'];

export const emptyEffects = (): Effects => ({
  meetingPass: 0, codeSpeed: 0, stressGain: 0, reportScore: 0, moveSpeed: 0, lateWindow: 0, testSpeed: 0, pcStamina: 0, timeGrace: 0, promoScore: 0,
});

export const isUnlocked = (s: GameState, it: Item): boolean => rankIndex(s.rank) >= rankIndex(it.unlock);
export const isOwned = (s: GameState, id: string): boolean => s.owned.includes(id);
export const isEquipped = (s: GameState, id: string): boolean => Object.values(s.equipped).includes(id);

/** 구매할 수 없는 이유 (없으면 null) */
export function buyBlockedReason(s: GameState, it: Item): string | null {
  if (isOwned(s, it.id)) return '이미 가지고 있습니다';
  if (it.gachaOnly) return '코스튬 뽑기로만 얻을 수 있습니다';
  if (!isUnlocked(s, it)) return '아직 살 수 없습니다';
  if (s.money < it.price) return '돈이 부족합니다';
  return null;
}

export function buyItem(s: GameState, id: string): void {
  const it = itemById(id);
  const why = buyBlockedReason(s, it);
  if (why) throw new Error(why);
  s.money -= it.price;
  s.owned.push(id);
}

/** 착용. 같은 칸의 기존 아이템은 벗겨지고, 세트는 상의/하의 두 칸을 함께 차지한다. */
export function equipItem(s: GameState, id: string): void {
  const it = itemById(id);
  if (!isOwned(s, id)) throw new Error('가지고 있지 않습니다');
  putOn(s.equipped, it);
}

/** 구매 여부와 무관하게 복사본에만 입어 본다. 실제 착용과 같은 슬롯 규칙을 쓴다. */
export function tryOnItem(outfit: Outfit, it: Item): Outfit {
  const preview = { ...outfit };
  putOn(preview, it);
  return preview;
}

function putOn(outfit: Outfit, it: Item): void {
  for (const slot of it.slots) removeFromSlot(outfit, slot);
  for (const slot of it.slots) outfit[slot] = it.id;
}

/** 해당 칸을 벗는다. 세트가 걸려 있으면 세트 전체가 벗겨진다. */
export function unequipSlot(s: GameState, slot: Slot): void {
  removeFromSlot(s.equipped, slot);
}

function removeFromSlot(outfit: Outfit, slot: Slot): void {
  const id = outfit[slot];
  if (!id) return;
  for (const sl of itemById(id).slots) delete outfit[sl];
}

/** 착용/해제 토글. 착용했으면 true */
export function toggleEquip(s: GameState, id: string): boolean {
  if (isEquipped(s, id)) { for (const sl of itemById(id).slots) unequipSlot(s, sl); return false; }
  equipItem(s, id);
  return true;
}

/** 지금 착용한 코스튬의 효과 합계 (비율 효과는 EFFECT_CAP 상한) */
export function equipEffects(s: GameState): Effects {
  const fx = emptyEffects();
  for (const it of outfitItems(s.equipped)) {
    for (const [k, v] of Object.entries(it.effects) as [EffectKind, number][]) fx[k] += v;
  }
  for (const k of Object.keys(fx) as EffectKind[]) if (!MINUTE_EFFECTS.includes(k)) fx[k] = Math.min(EFFECT_CAP, fx[k]);
  return fx;
}

export function outfitItems(outfit: Outfit): Item[] {
  const worn = new Set<string>();
  for (const slot of SLOTS) {
    const id = outfit[slot];
    if (id) worn.add(id);
  }
  return [...worn].map(itemById);
}

export const itemsForSlot = (slot: Slot): Item[] => ITEMS.filter((it) => it.slots[0] === slot);
