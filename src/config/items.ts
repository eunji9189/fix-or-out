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
  gachaOnly?: boolean; // 상점에서 팔지 않고 코스튬 뽑기로만 얻는다 (price는 0)
}
export const ITEMS: readonly Item[] = [
  { id: 'hair_twoblock', label: '깔끔한 투블럭', slots: ['hair'], price: 50_000, unlock: 'RESEARCHER', effects: { meetingPass: 0.03 }, color: 0x1f2937 },
  { id: 'hair_bob', label: '안쪽 C컬 단발', slots: ['hair'], price: 50_000, unlock: 'RESEARCHER', effects: { meetingPass: 0.03 }, color: 0x7c2d12 },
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
  { id: 'hair_rose', label: '로즈 골드 볼륨 웨이브', slots: ['hair'], price: 480_000, unlock: 'RESEARCHER', effects: { meetingPass: 0.06 }, color: 0xc2607e },
  { id: 'hair_cotton', label: '솜사탕 뽀글 펌', slots: ['hair'], price: 720_000, unlock: 'RESEARCHER', effects: { stressGain: 0.08 }, color: 0xf29ac0 },
  { id: 'hair_regent', label: '레드 볼륨 리젠트', slots: ['hair'], price: 850_000, unlock: 'SENIOR', effects: { reportScore: 0.06 }, color: 0xd03a48 },
  { id: 'hair_idol', label: '아이돌 하이포니테일', slots: ['hair'], price: 890_000, unlock: 'SENIOR', effects: { meetingPass: 0.06, stressGain: 0.04 }, color: 0xd0479a },
  { id: 'hair_wolf', label: '사이버 투톤 울프컷', slots: ['hair'], price: 1_100_000, unlock: 'PRINCIPAL', effects: { codeSpeed: 0.07 }, color: 0x3d6fe0 },
  { id: 'hair_drill', label: '골든 드릴 트윈테일', slots: ['hair'], price: 1_500_000, unlock: 'PART_LEAD', effects: { meetingPass: 0.08, promoScore: 0.03 }, color: 0xf2c14e },
  { id: 'hair_galaxy', label: '은하수 그라데이션 롱', slots: ['hair'], price: 1_800_000, unlock: 'TEAM_LEAD', effects: { stressGain: 0.06, reportScore: 0.06 }, color: 0x9a7ee6 },
  { id: 'hair_royal', label: '로열 업스타일 티아라', slots: ['hair'], price: 3_000_000, unlock: 'DIRECTOR', effects: { meetingPass: 0.08, promoScore: 0.06, reportScore: 0.04 }, color: 0xc4bdf0 },
  { id: 'top_tweed', label: '라벤더 트위드 재킷', slots: ['top'], price: 790_000, unlock: 'SENIOR', effects: { stressGain: 0.08, reportScore: 0.06 }, color: 0xad8dc9 },
  { id: 'top_velvet', label: '미드나잇 벨벳 블레이저', slots: ['top'], price: 1_240_000, unlock: 'TEAM_LEAD', effects: { reportScore: 0.10, promoScore: 0.04 }, color: 0x41456f },
  { id: 'bottom_pleats', label: '샴페인 핀턱 슬랙스', slots: ['bottom'], price: 620_000, unlock: 'SENIOR', effects: { lateWindow: 7, moveSpeed: 0.04 }, color: 0xd8b18b },
  { id: 'shoes_loafers', label: '버건디 페니 로퍼', slots: ['shoes'], price: 560_000, unlock: 'RESEARCHER', effects: { moveSpeed: 0.07 }, color: 0x883e51 },
  { id: 'acc_brooch', label: '달빛 진주 브로치', slots: ['acc'], price: 950_000, unlock: 'PRINCIPAL', effects: { meetingPass: 0.07, promoScore: 0.05 }, color: 0xffe5ab },
  // ---- 뽑기 전용 코스튬 세트 (config/gacha.ts). 외형은 시안 확정 전까지 색만 바뀌는 더미 ----
  { id: 'gacha_idol', label: '아이돌 코스튬', slots: ['top', 'bottom', 'shoes'], price: 0, unlock: 'RESEARCHER', effects: { meetingPass: 0.08, stressGain: 0.04 }, color: 0xff7eb6, gachaOnly: true },
  { id: 'gacha_santa', label: '산타걸 코스튬', slots: ['top', 'bottom', 'shoes'], price: 0, unlock: 'RESEARCHER', effects: { stressGain: 0.08, meetingPass: 0.04 }, color: 0xd9342b, gachaOnly: true },
  { id: 'gacha_suit', label: '수트 코스튬', slots: ['top', 'bottom', 'shoes'], price: 0, unlock: 'RESEARCHER', effects: { reportScore: 0.08, promoScore: 0.04 }, color: 0x1c2233, gachaOnly: true },
  { id: 'gacha_athena', label: '아테네 장군 코스튬', slots: ['top', 'bottom', 'shoes'], price: 0, unlock: 'RESEARCHER', effects: { promoScore: 0.06, reportScore: 0.06 }, color: 0xd4a93c, gachaOnly: true },
  { id: 'gacha_dino', label: '공룡 잠옷 코스튬', slots: ['top', 'bottom', 'shoes'], price: 0, unlock: 'RESEARCHER', effects: { stressGain: 0.10, pcStamina: 0.04 }, color: 0x6cbf5a, gachaOnly: true },
  { id: 'gacha_mouse', label: '노란 전기쥐 잠옷', slots: ['top', 'bottom', 'shoes'], price: 0, unlock: 'RESEARCHER', effects: { codeSpeed: 0.08, moveSpeed: 0.04 }, color: 0xf7d33c, gachaOnly: true },
  { id: 'gacha_cloi', label: 'LG전자 클로이 코스튬', slots: ['top', 'bottom', 'shoes'], price: 0, unlock: 'RESEARCHER', effects: { testSpeed: 0.08, codeSpeed: 0.05 }, color: 0xeef1f5, gachaOnly: true },
];
/** 상점에서 파는 아이템 (뽑기 전용 제외) */
export const STORE_ITEMS: readonly Item[] = ITEMS.filter((it) => !it.gachaOnly);
export const itemById = (id: string): Item => {
  const it = ITEMS.find((x) => x.id === id);
  if (!it) throw new Error(`unknown item ${id}`);
  return it;
};
