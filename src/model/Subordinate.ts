import type { SubTier, SubType } from '../config/subordinates';

export interface Subordinate {
  id: number;
  name: string;
  type: SubType;
  tier: SubTier;
  xp: number; // 처리한 단계 수 (숙련도)
  morale: number; // 0~100 (AI는 항상 100)
  praisedToday: boolean;
}
