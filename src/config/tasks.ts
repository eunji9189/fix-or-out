import type { IconName } from './assets';
import type { ResourceKey } from '../model/Player';
import type { StepDef, StepKind, TaskType } from '../model/Task';

/** amount 단위: mash=누른 횟수, hold=초, auto/start=게임 분 */
export const STEP_DEFS: Record<StepKind, StepDef> = {
  DOC: { station: 'PC', mode: 'hold', amount: 2.5 },
  CODE: { station: 'PC', mode: 'mash', amount: 12 },
  TRAIN: { station: 'PC', mode: 'auto', amount: 40 },
  VERIFY: { station: 'PC', mode: 'hold', amount: 2 }, // 이상값 찾기 미니게임 전 임시 방식
  COMMIT: { station: 'PC', mode: 'instant', amount: 0 },
  EDU: { station: 'PC', mode: 'auto', amount: 25 },
  VIDEO_CALL: { station: 'PC', mode: 'auto', amount: 30 }, // 고정 시각 이벤트는 이후 마일스톤
  FLASH: { station: 'BUILD', mode: 'auto', amount: 30 },
  VEHICLE_TEST: { station: 'VEHICLE', mode: 'start', amount: 30 },
  LOGGING: { station: 'VEHICLE', mode: 'start', amount: 25 },
};

export const STEP_ICON: Record<StepKind, IconName> = {
  DOC: 'DOC', CODE: 'COD', TRAIN: 'TRN', VERIFY: 'VER', COMMIT: 'CMT',
  EDU: 'EDU', VIDEO_CALL: 'VID', FLASH: 'FLS', VEHICLE_TEST: 'TST', LOGGING: 'LOG',
};

/** 업무 유형 (PLAN 8.1 중 고정 시각 업무인 화상회의 제외). dueMul은 파이프라인 길이 보정. */
export const TASK_TYPES: readonly TaskType[] = [
  { id: 'doc', label: '문서', steps: ['DOC'], value: 10, dueMul: 1, weight: 3, minDay: 1 },
  { id: 'edu', label: '교육', steps: ['EDU'], value: 5, dueMul: 1.2, weight: 1, minDay: 1 },
  { id: 'feature', label: '기능개발', steps: ['CODE', 'COMMIT'], value: 20, dueMul: 1.3, weight: 3, minDay: 1 },
  { id: 'bugfix', label: '버그수정', steps: ['CODE', 'FLASH', 'VEHICLE_TEST', 'COMMIT'], value: 35, dueMul: 2.2, weight: 2, minDay: 2 },
  { id: 'logging', label: '로깅', steps: ['LOGGING', 'VERIFY'], value: 25, dueMul: 1.5, weight: 2, minDay: 3 },
  // 직급 해금 업무 (M5)
  { id: 'train', label: '모델학습', steps: ['TRAIN', 'VERIFY', 'FLASH', 'VEHICLE_TEST'], value: 50, dueMul: 2.8, weight: 1, minDay: 1, minRank: 'SENIOR' },
  { id: 'release', label: '릴리즈', steps: ['COMMIT', 'FLASH', 'VEHICLE_TEST', 'DOC'], value: 60, dueMul: 2.6, weight: 1, minDay: 1, minRank: 'SENIOR' },
  { id: 'hotfix', label: '긴급수정', steps: ['CODE', 'FLASH', 'VEHICLE_TEST'], value: 80, dueMul: 1.5, weight: 1, minDay: 1, minRank: 'PRINCIPAL' },
];

export const taskTypeById = (id: string): TaskType => {
  const t = TASK_TYPES.find((x) => x.id === id);
  if (!t) throw new Error(`unknown task type ${id}`);
  return t;
};

/** 스테이션에 올릴 때 소모되는 리소스 */
export const STEP_RESOURCE: Partial<Record<StepKind, ResourceKey>> = {
  FLASH: 'board', VEHICLE_TEST: 'vehicle', LOGGING: 'vehicle', TRAIN: 'gpu',
};
