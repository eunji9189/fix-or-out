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
  RESEARCHER: { maxConcurrent: 3, spawnInterval: 60, baseDue: 180, dailyTarget: 150, repDecay: 0 },
  SENIOR: { maxConcurrent: 4, spawnInterval: 56, baseDue: 180, dailyTarget: 172, repDecay: 0 },
  PRINCIPAL: { maxConcurrent: 5, spawnInterval: 52, baseDue: 180, dailyTarget: 200, repDecay: 0.5 },
  PART_LEAD: { maxConcurrent: 5, spawnInterval: 49, baseDue: 175, dailyTarget: 210, repDecay: 1 },
  TEAM_LEAD: { maxConcurrent: 6, spawnInterval: 46, baseDue: 175, dailyTarget: 215, repDecay: 1 },
  DIRECTOR: { maxConcurrent: 6, spawnInterval: 44, baseDue: 170, dailyTarget: 220, repDecay: 1.5 },
  LAB_HEAD: { maxConcurrent: 7, spawnInterval: 42, baseDue: 170, dailyTarget: 225, repDecay: 2 },
  DIVISION_HEAD: { maxConcurrent: 7, spawnInterval: 40, baseDue: 165, dailyTarget: 230, repDecay: 2 },
};

/**
 * 연차가 쌓일수록 같은 직급 안에서도 업무가 조금씩 빨리 들어온다 (연차당 -2%, 최대 -15%).
 * 들어오는 양이 늘어난 만큼 기대 점수도 같이 오른다 (targetPaceMul).
 */
export const spawnPace = (day: number): number => Math.max(0.85, 1 - 0.02 * (yearOf(day) - 1));
export const targetPaceMul = (day: number): number => 2 - spawnPace(day);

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
/** 권고사직: 평판 10 미만이 5일 연속이면 경고, 15일 연속이면 Out (경고 후 10일) */
export const LOW_REP = 10;
export const WARN_DAYS = 5;
export const OUT_DAYS = 15;
/** 세이브/메모리에 남기는 일일 기록 수 */
export const HISTORY_KEEP = 60;
/** 전날 등급에 따른 팀 예산 지급 배수 (D는 지급 없음) */
export const BUDGET_GRADE_MUL: Record<'S' | 'A' | 'B' | 'C' | 'D', number> = { S: 1.5, A: 1.2, B: 1, C: 0.6, D: 0 };
/** 하루가 지날 때마다 들어오는 팀 예산의 기본 지급액 (직급별). 실제 지급액은 전날 등급 배수가 곱해진다 (M6, PLAN 14장). */
export const TEAM_BUDGET_BASE: Record<Rank, number> = {
  RESEARCHER: 60_000, SENIOR: 75_000, PRINCIPAL: 100_000, PART_LEAD: 140_000,
  TEAM_LEAD: 190_000, DIRECTOR: 250_000, LAB_HEAD: 325_000, DIVISION_HEAD: 400_000,
};
export const START_RESOURCES: Resources = { board: 3, gpu: 1, coffee: 2 };
export const RESOURCE_PRICE: Resources = { board: 20_000, gpu: 50_000, coffee: 3_000 };
/** 아직 게임플레이에서 쓰이지 않는 리소스 (사용처는 이후 마일스톤) */
export const UNUSED_RESOURCES: readonly (keyof Resources)[] = [];

/** 상사가 업무를 가져갔을 때 신뢰도 감소, 하루 N건 이상이면 면담 */
export const BOSS_TRUST_LOSS = 5;
/** 상사가 가져간 업무의 고과 감점 = 업무 가치 × 이 비율 (못 번 점수는 이미 빠져 있으므로 이중 감점을 줄인다) */
export const TAKEN_PENALTY_RATE = 0.5;
export const takenPenalty = (value: number): number => Math.round(value * TAKEN_PENALTY_RATE);
export const INTERVIEW_TAKEN_COUNT = 3;

/** 일일 고과 등급 (PLAN 10.1) */
export type Grade = 'S' | 'A' | 'B' | 'C' | 'D';
export const GRADE_MIN_RATE: readonly [Grade, number][] = [['S', 1.3], ['A', 1.05], ['B', 0.85], ['C', 0.6]];
export const REP_DELTA: Record<Grade, number> = { S: 6, A: 3, B: 1, C: -2, D: -5 };

// ---- M5: 성장 ----
export const RANKS: readonly Rank[] = ['RESEARCHER', 'SENIOR', 'PRINCIPAL', 'PART_LEAD', 'TEAM_LEAD', 'DIRECTOR', 'LAB_HEAD', 'DIVISION_HEAD'];
export const rankIndex = (r: Rank): number => RANKS.indexOf(r);
export const nextRank = (r: Rank): Rank | null => RANKS[rankIndex(r) + 1] ?? null;

/** 1개월 = 근무일 5일, 1년차 = 7일 (개발 편의로 압축, PLAN 5장은 60일) */
export const DAYS_PER_MONTH = 5;
export const DAYS_PER_YEAR = 7;
export const yearOf = (day: number): number => Math.floor((day - 1) / DAYS_PER_YEAR) + 1;

/** 진급 조건 (PLAN 10.3). blocked는 아직 구현되지 않은 이벤트가 필요한 조건이다. */
export interface PromotionReq {
  rep: number; // 퇴근 시점 평판 기준
  days: number; // 연속 일수
  minYear: number; // 최소 연차
  edu?: number; // 교육 업무 누적 이수 수
  reports?: number; // 상사 보고 성공 누적 횟수
  kpi?: number; // 팀 KPI: 최근 N개월 월평균 등급이 모두 A 이상
  execs?: number; // 경영진 회의 성공 누적 횟수
  clients?: number; // 고객사 회의 성공 누적 횟수 (대형 고객사 프로젝트 수주 대체)
  subs?: number; // 부하직원 수
  cutoff: number; // 심사 합격선
  cooldown: number; // 불합격 시 재도전 대기(일)
  blocked?: string; // 아직 구현되지 않은 조건
}
export const PROMOTION: Record<Rank, PromotionReq | null> = {
  RESEARCHER: { rep: 60, days: 3, minYear: 1, edu: 2, cutoff: 60, cooldown: 2 },
  SENIOR: { rep: 65, days: 4, minYear: 1, reports: 2, cutoff: 65, cooldown: 3 },
  PRINCIPAL: { rep: 70, days: 5, minYear: 2, subs: 1, cutoff: 70, cooldown: 4 },
  PART_LEAD: { rep: 75, days: 6, minYear: 3, subs: 3, reports: 3, cutoff: 75, cooldown: 5 },
  TEAM_LEAD: { rep: 80, days: 7, minYear: 5, kpi: 2, cutoff: 80, cooldown: 6 },
  DIRECTOR: { rep: 85, days: 8, minYear: 7, execs: 3, cutoff: 85, cooldown: 7 },
  LAB_HEAD: { rep: 90, days: 10, minYear: 10, clients: 5, cutoff: 90, cooldown: 10 },
  DIVISION_HEAD: null,
};

/** 직급별 사용 가능한 시설 수 (맵에는 최대치가 배치돼 있고, 나머지는 잠긴 자리로 보인다) */
export interface StationCounts { pc: number; build: number; car: number }
export const STATION_COUNTS: Record<Rank, StationCounts> = {
  RESEARCHER: { pc: 3, build: 1, car: 2 },
  SENIOR: { pc: 4, build: 2, car: 2 },
  PRINCIPAL: { pc: 5, build: 2, car: 3 },
  PART_LEAD: { pc: 5, build: 3, car: 3 },
  TEAM_LEAD: { pc: 6, build: 3, car: 3 },
  DIRECTOR: { pc: 6, build: 3, car: 3 },
  LAB_HEAD: { pc: 6, build: 3, car: 3 },
  DIVISION_HEAD: { pc: 6, build: 3, car: 3 },
};

/** 월급 (PLAN 14장, 5일마다). 성과급은 최근 5일 등급 평균에 따라 +-20%.  */
export const SALARY: Record<Rank, number> = {
  RESEARCHER: 3_000_000, SENIOR: 4_000_000, PRINCIPAL: 5_500_000, PART_LEAD: 7_000_000,
  TEAM_LEAD: 9_000_000, DIRECTOR: 12_000_000, LAB_HEAD: 15_000_000, DIVISION_HEAD: 20_000_000,
};
export const GRADE_BONUS: Record<Grade, number> = { S: 0.2, A: 0.1, B: 0, C: -0.1, D: -0.2 };
export const START_MONEY = 300_000;
