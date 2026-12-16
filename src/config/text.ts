/** 화면에 보이는 한글 문구 모음 (표시 전용 — 로직은 영문 id를 쓴다) */
import type { Rank } from './balance';
import type { TileName } from './assets';
import type { ResourceKey } from '../model/Player';

export const RANK_KO: Record<Rank, string> = {
  RESEARCHER: '연구원', SENIOR: '선임연구원', PRINCIPAL: '책임연구원', PART_LEAD: '파트장',
  TEAM_LEAD: '팀장', DIRECTOR: '실장', LAB_HEAD: '연구소장', DIVISION_HEAD: '본부장',
};

export const RESOURCE_KO: Record<ResourceKey, string> = {
  board: '보드', vehicle: '차량 예약권', gpu: 'GPU 크레딧', coffee: '커피',
};

/** 상태 줄에 보이는 시설 이름 */
export const TILE_KO: Record<TileName, string> = {
  floor: '바닥', wall: '벽', pc: '개발 PC', build: '빌드 보드', car: '시험 차량', inbox: '업무 지시함',
  coffee: '커피 머신', boss_desk: '상사 자리', door: '회의실 문', sub_desk: '부하 자리', garage: '차고지 바닥', locked: '잠긴 자리',
};

/** 맵 위 타일 라벨 (16px 칸에 들어가도록 2글자 이내) */
export const TILE_SHORT_KO: Record<TileName, string> = {
  floor: '', wall: '', pc: 'PC', build: '빌드', car: '차량', inbox: '지시', coffee: '커피',
  boss_desk: '상사', door: '회의', sub_desk: '부하', garage: '', locked: '잠김',
};

export const TASK_LABEL_KO: Record<string, string> = {
  doc: '문서', edu: '교육', feature: '기능개발', bugfix: '버그수정', logging: '로깅',
  train: '모델학습', release: '릴리즈', hotfix: '긴급수정',
};
