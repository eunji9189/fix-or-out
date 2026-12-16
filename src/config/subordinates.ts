/** 부하직원 데이터 (PLAN 11장, M6). 수치는 밸런스 조정 대상. */
import type { Rank } from './balance';
import type { StepKind } from '../model/Task';

/** 부하 타입: 책상에서 대신 처리할 수 있는 단계가 다르다. ai는 모든 단계를 처리한다. */
export type SubType = 'dev' | 'doc' | 'test' | 'infra' | 'ai';
export const HUMAN_TYPES: readonly SubType[] = ['dev', 'doc', 'test', 'infra'];
export const SUB_TYPE_KO: Record<SubType, string> = { dev: '개발형', doc: '문서/PM형', test: '테스트형', infra: '빌드/인프라형', ai: 'AI' };
export const SUB_HANDLES: Record<SubType, readonly StepKind[] | 'ALL'> = {
  dev: ['CODE', 'COMMIT', 'TRAIN', 'VERIFY'],
  doc: ['DOC', 'EDU', 'VIDEO_CALL'],
  test: ['VEHICLE_TEST', 'LOGGING'],
  infra: ['FLASH'],
  ai: 'ALL',
};
export const SUB_TYPE_DESC: Record<SubType, string> = {
  dev: '코딩, 커밋, 학습, 검증', doc: '문서, 교육 + 모든 업무 due +10%', test: '차량 시험, 로깅', infra: '빌드 (회수가 늦어도 품질 유지)',
  ai: '모든 단계 처리, 최상급 속도와 품질, 사기 없음',
};

export type SubTier = 'INTERN' | 'JUNIOR' | 'SENIOR' | 'PRINCIPAL' | 'AI';
export const SUB_TIERS: readonly SubTier[] = ['INTERN', 'JUNIOR', 'SENIOR', 'PRINCIPAL', 'AI'];
export interface SubTierDef {
  label: string;
  fee: number; // 일회성 도입비 (팀 예산, 환불 없음)
  unlock: Rank; // 이 직급부터 채용 가능
  speed: number; // 작업 속도 배율
  quality: number; // 품질 배율
}
export const SUB_TIER: Record<SubTier, SubTierDef> = {
  INTERN: { label: '인턴', fee: 300_000, unlock: 'SENIOR', speed: 0.7, quality: 0.9 },
  JUNIOR: { label: '신입 연구원', fee: 500_000, unlock: 'PRINCIPAL', speed: 0.85, quality: 0.95 },
  SENIOR: { label: '선임 연구원', fee: 800_000, unlock: 'PART_LEAD', speed: 1.0, quality: 1.0 },
  PRINCIPAL: { label: '책임 연구원', fee: 1_200_000, unlock: 'TEAM_LEAD', speed: 1.2, quality: 1.1 },
  AI: { label: 'AI 에이전트 (최고급)', fee: 2_500_000, unlock: 'PRINCIPAL', speed: 2.0, quality: 1.2 },
};

/** 직급별 TO(부하 인원 슬롯). minYear: 이 연차부터 TO가 열린다 (선임은 2년차부터). 맵의 부하 자리는 최대 14개. */
export const SUB_TO: Record<Rank, { to: number; minYear: number }> = {
  RESEARCHER: { to: 0, minYear: 1 }, SENIOR: { to: 1, minYear: 2 }, PRINCIPAL: { to: 2, minYear: 1 }, PART_LEAD: { to: 3, minYear: 1 },
  TEAM_LEAD: { to: 5, minYear: 1 }, DIRECTOR: { to: 7, minYear: 1 }, LAB_HEAD: { to: 9, minYear: 1 }, DIVISION_HEAD: { to: 12, minYear: 1 },
};

/** 단계 하나를 처리하는 데 걸리는 기본 시간 (게임 분, 속도 1.0 기준) */
export const SUB_STEP_MIN: Record<StepKind, number> = {
  DOC: 30, CODE: 40, TRAIN: 40, VERIFY: 25, COMMIT: 5, EDU: 25, VIDEO_CALL: 30, FLASH: 30, VEHICLE_TEST: 30, LOGGING: 25,
};

// 사기 / 숙련도
export const START_MORALE = 70;
export const MORALE_DAILY_DROP = 5;
export const PRAISE_MORALE = 10;
export const PARTY_MORALE = 20;
export const PARTY_COST = 100_000;
export const PARTY_STAMINA_COST = 10;
export const LOW_MORALE = 40; // 이하이면 실수가 늘고(품질 x0.85) 느려진다(x0.8)
export const LOW_MORALE_QUALITY = 0.85;
export const LOW_MORALE_SPEED = 0.8;
export const SUB_XP_PER_LEVEL = 6;
export const SUB_MAX_LEVEL = 4;
export const SUB_LEVEL_SPEED = 0.05;
export const DOC_DUE_BONUS = 1.1;
/** 업무 분배 담당: TO와 무관한 별도 1명. 지시함 옆에 서서 업무를 부하 책상으로 나눠 준다. 가격은 선임급. */
export const DISPATCHER_FEE = SUB_TIER.SENIOR.fee;
export const DISPATCHER_UNLOCK: Rank = 'SENIOR';
export const DISPATCHER_POS = { x: 4, y: 2 }; // 지시함 바로 옆
export const DISPATCH_MIN = 6; // 업무 하나를 나눠 주는 간격 (게임 분, 선임급 속도 1.0 기준)

export const SUB_NAMES: readonly string[] = [
  '김하늘', '이서준', '박지우', '최민서', '정도윤', '한수아', '오하준', '윤서연', '장예준', '임지안', '강시우', '조은서', '신유찬', '배서윤',
];
