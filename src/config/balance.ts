/** 직급별 밸런스 (PLAN 16장 초안). M7에서 조정. */
export type Rank = 'RESEARCHER' | 'SENIOR' | 'PRINCIPAL' | 'PART_LEAD' | 'TEAM_LEAD' | 'DIRECTOR' | 'LAB_HEAD' | 'DIVISION_HEAD';

export interface RankBalance {
  maxConcurrent: number; // 동시 업무 최대
  spawnInterval: number; // 생성 간격 (게임 분)
  baseDue: number; // 기본 due (게임 분)
  dailyTarget: number; // 일일 기대 점수
}

export const RANK_BALANCE: Record<Rank, RankBalance> = {
  RESEARCHER: { maxConcurrent: 3, spawnInterval: 60, baseDue: 180, dailyTarget: 60 },
  SENIOR: { maxConcurrent: 4, spawnInterval: 50, baseDue: 160, dailyTarget: 100 },
  PRINCIPAL: { maxConcurrent: 5, spawnInterval: 45, baseDue: 150, dailyTarget: 150 },
  PART_LEAD: { maxConcurrent: 5, spawnInterval: 40, baseDue: 140, dailyTarget: 220 },
  TEAM_LEAD: { maxConcurrent: 6, spawnInterval: 35, baseDue: 130, dailyTarget: 300 },
  DIRECTOR: { maxConcurrent: 6, spawnInterval: 30, baseDue: 120, dailyTarget: 400 },
  LAB_HEAD: { maxConcurrent: 7, spawnInterval: 30, baseDue: 110, dailyTarget: 520 },
  DIVISION_HEAD: { maxConcurrent: 7, spawnInterval: 25, baseDue: 100, dailyTarget: 650 },
};

/** 인박스(업무 지시함)에 쌓이는 최대 카드 수 */
export const INBOX_CAPACITY = 4;
/** 처음 근무 시작할 때 바로 깔리는 업무 수 */
export const INITIAL_TASKS = 2;
/** due 게이지 구간 경계 (PLAN 8.3) */
export const DUE_YELLOW = 0.5;
export const DUE_RED = 0.2;
/** 정시배수 (PLAN 10.1) */
export const TIME_MULT = { early: 1.2, normal: 1.0, late: 0.8 };
/** 빌드 완료 후 회수 유예(게임 분), 이후 1분당 품질 감소량, 최저 품질 */
export const BUILD_GRACE_MIN = 30;
export const BUILD_DECAY_PER_MIN = 0.005;
export const MIN_QUALITY = 0.6;
