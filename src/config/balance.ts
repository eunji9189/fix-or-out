import type { Resources } from '../model/Player';

/** 직급별 밸런스 (PLAN 16장 초안). M7에서 조정. */
export type Rank = 'RESEARCHER' | 'SENIOR' | 'PRINCIPAL' | 'PART_LEAD' | 'TEAM_LEAD' | 'DIRECTOR' | 'LAB_HEAD' | 'DIVISION_HEAD';

export interface RankBalance {
  maxConcurrent: number; // 동시 업무 최대
  spawnInterval: number; // 생성 간격 (게임 분)
  baseDue: number; // 기본 due (게임 분)
  dailyTarget: number; // 일일 기대 점수
  repDecay: number; // 평판 자연 감소/일
}

export const RANK_BALANCE: Record<Rank, RankBalance> = {
  RESEARCHER: { maxConcurrent: 3, spawnInterval: 60, baseDue: 180, dailyTarget: 60, repDecay: 0 },
  SENIOR: { maxConcurrent: 4, spawnInterval: 50, baseDue: 160, dailyTarget: 100, repDecay: 0 },
  PRINCIPAL: { maxConcurrent: 5, spawnInterval: 45, baseDue: 150, dailyTarget: 150, repDecay: 0.5 },
  PART_LEAD: { maxConcurrent: 5, spawnInterval: 40, baseDue: 140, dailyTarget: 220, repDecay: 1 },
  TEAM_LEAD: { maxConcurrent: 6, spawnInterval: 35, baseDue: 130, dailyTarget: 300, repDecay: 1 },
  DIRECTOR: { maxConcurrent: 6, spawnInterval: 30, baseDue: 120, dailyTarget: 400, repDecay: 1.5 },
  LAB_HEAD: { maxConcurrent: 7, spawnInterval: 30, baseDue: 110, dailyTarget: 520, repDecay: 2 },
  DIVISION_HEAD: { maxConcurrent: 7, spawnInterval: 25, baseDue: 100, dailyTarget: 650, repDecay: 2 },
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

// ---- M3: 하루 루프 ----
export const START_REPUTATION = 50;
export const START_BOSS_TRUST = 50;
export const START_BUDGET = 300_000;
/** 하루가 지날 때마다 들어오는 팀 예산 (월 단위 지급은 M6에서 대체) */
export const DAILY_STIPEND = 120_000;
export const START_RESOURCES: Resources = { board: 3, vehicle: 4, gpu: 1, coffee: 2 };
export const RESOURCE_PRICE: Resources = { board: 20_000, vehicle: 15_000, gpu: 50_000, coffee: 3_000 };
/** 아직 게임플레이에서 쓰이지 않는 리소스 (사용처는 이후 마일스톤) */
export const UNUSED_RESOURCES: readonly (keyof Resources)[] = ['gpu', 'coffee'];

/** 상사가 업무를 가져갔을 때 신뢰도 감소, 하루 N건 이상이면 면담 */
export const BOSS_TRUST_LOSS = 5;
export const INTERVIEW_TAKEN_COUNT = 3;

/** 일일 고과 등급 (PLAN 10.1) */
export type Grade = 'S' | 'A' | 'B' | 'C' | 'D';
export const GRADE_MIN_RATE: readonly [Grade, number][] = [['S', 1.3], ['A', 1.05], ['B', 0.85], ['C', 0.6]];
export const REP_DELTA: Record<Grade, number> = { S: 6, A: 3, B: 1, C: -2, D: -5 };

/** 진급 조건 중 평판/연속일 (PLAN 10.3). 추가 조건과 심사 이벤트는 M5. */
export const PROMOTION: Record<Rank, { rep: number; days: number } | null> = {
  RESEARCHER: { rep: 60, days: 3 }, SENIOR: { rep: 65, days: 4 }, PRINCIPAL: { rep: 70, days: 5 },
  PART_LEAD: { rep: 75, days: 6 }, TEAM_LEAD: { rep: 80, days: 7 }, DIRECTOR: { rep: 85, days: 8 },
  LAB_HEAD: { rep: 90, days: 10 }, DIVISION_HEAD: null,
};
