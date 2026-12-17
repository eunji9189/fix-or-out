/** M5 성장 시스템 수치 (스킬, 체력/스트레스, 퇴근 후 활동). 밸런스는 M7에서 조정. */
import type { SkillKey, Skills } from '../model/Player';
import type { StepKind } from '../model/Task';

// ---- 스킬 (PLAN 13장) ----
export const SKILL_KO: Record<SkillKey, string> = { coding: '코딩', doc: '문서', hwTest: 'HW테스트', comm: '소통' };
/** 단계가 어느 스킬을 쓰는지 (PLAN 7.1) */
export const STEP_SKILL: Record<StepKind, SkillKey | null> = {
  DOC: 'doc', CODE: 'coding', TRAIN: 'coding', VERIFY: 'hwTest', COMMIT: 'coding',
  EDU: null, VIDEO_CALL: 'comm', FLASH: 'hwTest', VEHICLE_TEST: 'hwTest', LOGGING: 'hwTest',
};
/** 누적 XP가 이 값 이상이면 해당 레벨 (인덱스 = 레벨) */
export const SKILL_LEVEL_XP: readonly number[] = [0, 10, 30, 60, 100, 150];
export const SKILL_MAX_LEVEL = SKILL_LEVEL_XP.length - 1;
/** 스킬 1레벨당 해당 단계 작업량 감소 (최대 레벨에서 20%) */
export const SKILL_SPEED_PER_LEVEL = 0.04;
/** 업무 가치 / 이 값 = 완료 시 얻는 XP */
export const XP_PER_VALUE = 5;
/** 교육 업무 완료 시 가장 낮은 스킬에 주는 XP */
export const EDU_XP = 6;
export const emptySkills = (): Skills => ({ coding: 0, doc: 0, hwTest: 0, comm: 0 });

// ---- 지능 스탯: 자기계발로 키우고, 레벨이 오를수록 한 번에 들 수 있는 업무가 늘어난다 (선임연구원부터, 최대 3개) ----
export const INTELLIGENCE_KO = '지능';
export const INTELLIGENCE_MIN_RANK_IDX = 1; // SENIOR부터 효과가 있고 자기계발로 올릴 수 있다
/** 누적 XP가 이 값 이상이면 해당 지능 레벨 (인덱스 = 레벨). 레벨 + 1 = 동시에 들 수 있는 업무 수 */
export const INTEL_LEVEL_XP: readonly number[] = [0, 36, 90];
/** 완료한 업무 1건당 얻는 지능 XP (선임연구원부터) */
export const INTEL_XP_PER_TASK = 1;
export const INTEL_MAX_LEVEL = INTEL_LEVEL_XP.length - 1;
export type StudyKey = SkillKey | 'intel';

// ---- 체력 / 스트레스 (PLAN 13장) ----
export const START_STAMINA = 100;
export const MAX_STAMINA_CAP = 130;
export const STAMINA_DRAIN_MASH = 0.6; // 연타 1회
export const STAMINA_DRAIN_HOLD = 4; // 홀드 1초
export const STAMINA_EMPTY_SPEED = 0.5; // 체력 0이면 작업 속도 50%
export const NIGHT_RECOVERY = 40; // 퇴근하면 하룻밤 사이 회복
export const COFFEE_STAMINA = 30;
export const COFFEE_LUNCH_MULT = 1.5; // 점심시간 보너스
export const LUNCH_START_MIN = 12 * 60;
export const LUNCH_END_MIN = 13 * 60;
export const STRESS_PER_TAKEN = 4; // 상사가 업무를 가져갈 때마다
export const STRESS_NIGHT_RECOVERY = 5;
export const BURNOUT_STRESS = 80;
export const BURNOUT_TARGET_MUL = 1.15; // 번아웃: 다음 날 기대 점수 상승

// ---- 이벤트 일정 ----
export const MEETING_EVERY = 5; // 팀 주간회의: 5일마다
export const MEETING_DAY_OFFSET = 3; // day % 5 === 3
export const MEETING_START_MIN = 10 * 60;
export const MEETING_LATE_MIN = 11 * 60; // 이후 입장하면 지각
export const meetingDay = (day: number): boolean => day % MEETING_EVERY === MEETING_DAY_OFFSET;
export type DoorEvent = 'WEEKLY' | 'CLIENT' | 'EXEC';
/** 위쪽 회의실 문에서 오늘 열리는 이벤트 (하루 최대 1개): 주간회의(3일째) / 고객사 회의(1일째, 책임~) / 경영진 회의(5일째, 실장~) */
export function doorEvent(day: number, rankIdx: number): DoorEvent | null {
  if (meetingDay(day)) return 'WEEKLY';
  if (day % MEETING_EVERY === 1 && rankIdx >= 2) return 'CLIENT';
  if (day % MEETING_EVERY === 0 && rankIdx >= 5) return 'EXEC';
  return null;
}
export const DOOR_EVENT_KO: Record<DoorEvent, string> = { WEEKLY: '팀 주간회의', CLIENT: '고객사 회의', EXEC: '경영진 회의' };

// ---- 퇴근 후 활동 (PLAN 13장) ----
export type ActivityId = 'study' | 'game' | 'exercise' | 'hobby' | 'rest' | 'party' | 'overtime';
export interface ActivityDef { id: ActivityId; label: string; cost: number; desc: string; disabled?: string }
export const ACTIVITIES: readonly ActivityDef[] = [
  { id: 'study', label: '자기계발', cost: 30_000, desc: '스킬/지능 XP +12, 스트레스 +5' },
  { id: 'game', label: '게임', cost: 0, desc: '스트레스 -15, 체력 +10' },
  { id: 'exercise', label: '운동', cost: 10_000, desc: '최대 체력 +1, 다음 날 이동 속도 +5%' },
  { id: 'hobby', label: '취미', cost: 20_000, desc: '스트레스 -10, 소통 XP +6' },
  { id: 'rest', label: '휴식', cost: 0, desc: '다음 날 체력 100%로 시작' },
  { id: 'party', label: '회식', cost: 100_000, desc: '부하직원 사기 +20, 내일 체력 -10' },
  { id: 'overtime', label: '야근', cost: 0, desc: '미완료 업무 처리 (근무 연장)', disabled: '추후 업데이트' },
];
export const STUDY_XP = 12;
export const SLOTS_NORMAL = 2;
export const SLOTS_MONTH_END = 3;
export const MOVE_BUFF_MUL = 1.05;
