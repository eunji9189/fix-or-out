import { GAME_HEIGHT, GAME_WIDTH, MAX_ZOOM } from '../config/constants';

/** 창 크기에 들어가는 가장 큰 정수 배율 (최소 1, 최대 MAX_ZOOM). nearest-neighbor 선명도 유지용. */
export function computeZoom(winW: number, winH: number): number {
  const z = Math.floor(Math.min(winW / GAME_WIDTH, winH / GAME_HEIGHT));
  return Math.max(1, Math.min(MAX_ZOOM, z));
}
