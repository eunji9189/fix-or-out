/** 코스튬 상점 데이터 (PLAN 12.3, M6). 수치는 밸런스 조정 대상이며 이 파일에서만 관리한다. */
import type { Rank } from './balance';

export type Slot = 'hair' | 'top' | 'bottom' | 'shoes' | 'acc';
export const SLOTS: readonly Slot[] = ['hair', 'top', 'bottom', 'shoes', 'acc'];
export const SLOT_KO: Record<Slot, string> = { hair: '헤어', top: '상의', bottom: '하의', shoes: '신발', acc: '액세서리' };

export type EffectKind = 'meetingPass' | 'codeSpeed' | 'stressGain' | 'reportScore' | 'moveSpeed' | 'lateWindow' | 'testSpeed' | 'pcStamina' | 'timeGrace' | 'promoScore';
export type Effects = Record<EffectKind, number>;
export const EFFECT_KO: Record<EffectKind, string> = {
  meetingPass: '회의 성공률', codeSpeed: '코딩 속도', stressGain: '스트레스 증가 감소', reportScore: '보고 점수', moveSpeed: '이동 속도',
  lateWindow: '지각 기준 연장', testSpeed: '차량 시험 시간 단축', pcStamina: 'PC 작업 체력 소모 감소', timeGrace: '정시 판정 유예', promoScore: '심사 질의 점수',
};
/** 분 단위 효과 (상한 없음). 나머지는 비율이고 같은 종류 합계가 EFFECT_CAP까지만 적용된다. */
export const MINUTE_EFFECTS: readonly EffectKind[] = ['lateWindow', 'timeGrace'];
export const EFFECT_CAP = 0.15;

export interface Item {
  id: string; label: string; slots: Slot[]; price: number; unlock: Rank; effects: Partial<Effects>; color: number;
}
export const ITEMS: readonly Item[] = [
  { id: 'hair_twoblock', label: '깔끔한 투블럭', slots: ['hair'], price: 50_000, unlock: 'RESEARCHER', effects: { meetingPass: 0.03 }, color: 0x1f2937 },
  { id: 'hair_bob', label: '단정한 단발', slots: ['hair'], price: 50_000, unlock: 'RESEARCHER', effects: { meetingPass: 0.03 }, color: 0x7c2d12 },
  { id: 'top_check', label: '체크 셔츠', slots: ['top'], price: 80_000, unlock: 'RESEARCHER', effects: { codeSpeed: 0.05 }, color: 0xdc2626 },
  { id: 'top_hoodie', label: '개발자 후드집업', slots: ['top'], price: 150_000, unlock: 'PRINCIPAL', effects: { codeSpeed: 0.08, stressGain: 0.05 }, color: 0x6b7280 },
  { id: 'top_blazer', label: '블레이저', slots: ['top'], price: 300_000, unlock: 'TEAM_LEAD', effects: { reportScore: 0.05 }, color: 0x1e3a8a },
  { id: 'bottom_jogger', label: '편한 조거 팬츠', slots: ['bottom'], price: 60_000, unlock: 'RESEARCHER', effects: { moveSpeed: 0.03 }, color: 0x374151 },
  { id: 'bottom_slacks', label: '슬랙스', slots: ['bottom'], price: 120_000, unlock: 'SENIOR', effects: { lateWindow: 5 }, color: 0x111827 },
  { id: 'shoes_runner', label: '러닝화', slots: ['shoes'], price: 90_000, unlock: 'RESEARCHER', effects: { moveSpeed: 0.05 }, color: 0xf8fafc },
  { id: 'shoes_safety', label: '안전화', slots: ['shoes'], price: 110_000, unlock: 'RESEARCHER', effects: { testSpeed: 0.05 }, color: 0xca8a04 },
  { id: 'acc_glasses', label: '블루라이트 안경', slots: ['acc'], price: 70_000, unlock: 'RESEARCHER', effects: { pcStamina: 0.05 }, color: 0x38bdf8 },
  { id: 'acc_watch', label: '스마트워치', slots: ['acc'], price: 200_000, unlock: 'SENIOR', effects: { timeGrace: 5 }, color: 0x22d3ee },
  { id: 'set_suit', label: '맞춤 정장 (상의+하의)', slots: ['top', 'bottom'], price: 1_500_000, unlock: 'LAB_HEAD', effects: { promoScore: 0.05, reportScore: 0.05 }, color: 0x0f172a },
  { id: 'hair_rose', label: '로즈 브라운 보브', slots: ['hair'], price: 480_000, unlock: 'RESEARCHER', effects: { meetingPass: 0.06 }, color: 0x99516b },
  { id: 'top_tweed', label: '라벤더 트위드 재킷', slots: ['top'], price: 790_000, unlock: 'SENIOR', effects: { stressGain: 0.08, reportScore: 0.06 }, color: 0xad8dc9 },
  { id: 'top_velvet', label: '미드나잇 벨벳 블레이저', slots: ['top'], price: 1_240_000, unlock: 'TEAM_LEAD', effects: { reportScore: 0.10, promoScore: 0.04 }, color: 0x41456f },
  { id: 'bottom_pleats', label: '샴페인 핀턱 슬랙스', slots: ['bottom'], price: 620_000, unlock: 'SENIOR', effects: { lateWindow: 7, moveSpeed: 0.04 }, color: 0xd8b18b },
  { id: 'shoes_loafers', label: '버건디 페니 로퍼', slots: ['shoes'], price: 560_000, unlock: 'RESEARCHER', effects: { moveSpeed: 0.07 }, color: 0x883e51 },
  { id: 'acc_brooch', label: '달빛 진주 브로치', slots: ['acc'], price: 950_000, unlock: 'PRINCIPAL', effects: { meetingPass: 0.07, promoScore: 0.05 }, color: 0xffe5ab },
];
export const itemById = (id: string): Item => {
  const it = ITEMS.find((x) => x.id === id);
  if (!it) throw new Error(`unknown item ${id}`);
  return it;
};
