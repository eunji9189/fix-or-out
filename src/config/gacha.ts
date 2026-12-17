/** 코스튬 뽑기 수치. 밸런스 조정은 이 파일에서만 한다. */

/** 1회 뽑기 비용 (개인 돈) */
export const GACHA_COST = 100_000;
/** 뽑기 전용 코스튬 세트 하나당 기본 확률. 나머지 확률은 값싼 상점 아이템이 똑같이 나눠 가진다. */
export const GACHA_SPECIAL_RATE = 0.10;
/** 희귀 코스튬: 확률이 더 낮고 뽑기 목록 맨 위에 특별한 색으로 보인다 */
export const GACHA_RARE_RATE: Readonly<Record<string, number>> = { gacha_santa: 0.05, gacha_cloi: 0.05 };
/** 목록 순서 (희귀 코스튬이 먼저) */
export const GACHA_SPECIAL_IDS = [
  'gacha_santa', 'gacha_cloi', 'gacha_idol', 'gacha_suit', 'gacha_valkyrie', 'gacha_dino', 'gacha_mouse',
] as const;
/** 이 가격 이하의 상점 아이템이 '꽝' 칸으로 나온다 */
export const GACHA_CHEAP_MAX_PRICE = 100_000;
/** 이미 가진 것이 나오면 돌려주는 돈 */
export const GACHA_DUP_REFUND = 50_000;
