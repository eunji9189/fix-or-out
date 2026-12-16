/** 금액 표기: 300,000원 */
export const money = (n: number): string => `${Math.round(n).toLocaleString('en-US')}원`;
export const signed = (n: number): string => (n >= 0 ? `+${n}` : `${n}`);
