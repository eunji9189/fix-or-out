import type { Rank } from '../config/balance';
export type StationKind = 'PC' | 'BUILD' | 'VEHICLE' | 'DESK';
export type StepKind = 'DOC' | 'CODE' | 'TRAIN' | 'VERIFY' | 'COMMIT' | 'EDU' | 'VIDEO_CALL' | 'FLASH' | 'VEHICLE_TEST' | 'LOGGING';
export type TaskState = 'SPAWNED' | 'CARRIED' | 'AT_STATION' | 'IN_PROGRESS' | 'STEP_DONE' | 'COMPLETED' | 'ESCALATED' | 'TAKEN_OVER';

/**
 * 작업 방식
 * - mash: Space 연타 (progress 1회당 +1)
 * - hold: Space 홀드 (progress = 누른 초)
 * - instant: 스테이션에 올리는 즉시 완료
 * - auto: 올리면 자동 진행 (게임 분 단위)
 * - start: Space로 시작해야 하고(차량 시험 주행 미니게임), 시작 후엔 자동 진행 (게임 분 단위)
 */
export type WorkMode = 'mash' | 'hold' | 'instant' | 'auto' | 'start';

export interface StepDef { station: StationKind; mode: WorkMode; amount: number }
export interface TaskType {
  id: string; label: string; steps: StepKind[]; value: number; dueMul: number; weight: number; minDay: number;
  /** 이 직급 이상에서만 나온다 (직급별 업무 해금, PLAN 8.1) */
  minRank?: Rank;
}

export interface Task {
  id: number;
  typeId: string;
  label: string;
  steps: StepKind[];
  stepIndex: number;
  value: number;
  createdAt: number; // 게임 분
  dueAt: number; // 게임 분
  state: TaskState;
  quality: number; // 0.6 ~ 1.3
  progress: number;
  stationId: string | null;
  stepDoneAt: number | null;
  score: number;
  /** due 초과: 상사가 이 업무를 가지러 오는 중 (완료하면 막을 수 있다) */
  escalated: boolean;
  /** 코딩 단계에서 지금 눌러야 하는 키 (A~Z) */
  typeKey: string | null;
  /** 코딩 단계: 한 번에 보여 주는 키 묶음(4개)과 지금 눌러야 할 위치 */
  typeSeq: string[];
  typeIdx: number;
}

/** 부하 책상(DESK)에 앉은 부하가 업무를 대신 처리하는 방식 (M6) */
export interface SubInfo {
  subId: number; name: string;
  handles: (k: StepKind) => boolean;
  speed: number; // 작업 속도 배율 (사기/숙련도 반영)
  quality: number; // 처리한 단계의 품질 배율
}
export interface Station { id: string; kind: StationKind; x: number; y: number; taskId: number | null; sub?: SubInfo }
