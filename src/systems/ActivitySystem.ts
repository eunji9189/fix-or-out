/** 퇴근 후 활동 (PLAN 13장). 슬롯 수, 선택 가능 여부, 효과 반영. */
import {
  ACTIVITIES, MAX_STAMINA_CAP, SLOTS_MONTH_END, SLOTS_NORMAL, STUDY_XP, type ActivityDef, type ActivityId, type StudyKey,
} from '../config/growth';
import { DAYS_PER_MONTH } from '../config/balance';
import type { GameState } from '../core/GameState';
import { SKILL_KEYS } from '../model/Player';
import { addIntelXp, addSkillXp, carryCapFor, intelUnlocked } from './ProgressionSystem';
import { applyParty, partyBlockedReason } from './SubordinateSystem';
import { equipEffects } from './WardrobeSystem';

export const slotsFor = (day: number): number => (day % DAYS_PER_MONTH === 0 ? SLOTS_MONTH_END : SLOTS_NORMAL);
export const activityDef = (id: ActivityId): ActivityDef => ACTIVITIES.find((a) => a.id === id)!;

/** 자기계발로 공부할 수 있는 항목: 스킬 4개 + (선임연구원부터) 지능 */
export const studyTargets = (s: GameState): StudyKey[] => [...SKILL_KEYS, ...(intelUnlocked(s) ? (['intel'] as const) : [])];

/** 선택할 수 없는 이유 (없으면 null) */
export function blockedReason(s: GameState, id: ActivityId): string | null {
  const a = activityDef(id);
  if (a.disabled) return a.disabled;
  if (id === 'party') return partyBlockedReason(s);
  if (s.money < a.cost) return '돈이 부족합니다';
  return null;
}

/** 활동 1회를 반영하고 결과 문구를 돌려준다. skill은 자기계발에서 고른 스킬. */
export function applyActivity(s: GameState, id: ActivityId, skill?: StudyKey): string {
  const why = blockedReason(s, id);
  if (why) throw new Error(why);
  if (id === 'party') { applyParty(s); return '회식! 부하직원 사기 +20 (내일 체력 -10)'; }
  s.money -= activityDef(id).cost;
  switch (id) {
    case 'study': {
      if (!skill) throw new Error('스킬을 골라야 합니다');
      if (skill === 'intel' && !intelUnlocked(s)) throw new Error('지능은 선임연구원부터 올릴 수 있습니다');
      const up = skill === 'intel' ? addIntelXp(s, STUDY_XP) : addSkillXp(s, { [skill]: STUDY_XP }).length > 0;
      s.stress = Math.min(100, s.stress + Math.round(5 * (1 - equipEffects(s).stressGain)));
      if (skill === 'intel') return up ? `지능이 올랐습니다! 이제 업무를 ${carryCapFor(s)}개까지 들 수 있습니다` : '공부했습니다 (지능 XP, 스트레스 +5)';
      return up ? '스킬 레벨이 올랐습니다' : '공부했습니다 (스트레스 +5)';
    }
    case 'game': s.stress = Math.max(0, s.stress - 15); s.stamina = Math.min(s.maxStamina, s.stamina + 10); return '게임으로 기분 전환! (스트레스 -15)';
    case 'exercise': s.maxStamina = Math.min(MAX_STAMINA_CAP, s.maxStamina + 1); s.moveBuff = true; return '운동 완료 (최대 체력 +1, 내일 이동 속도 +5%)';
    case 'hobby': s.stress = Math.max(0, s.stress - 10); addSkillXp(s, { comm: 6 }); return '취미 생활 (스트레스 -10, 소통 XP +6)';
    case 'rest': s.stamina = s.maxStamina; return '푹 쉬었습니다 (내일 체력 100%)';
    default: throw new Error('지원하지 않는 활동');
  }
}
