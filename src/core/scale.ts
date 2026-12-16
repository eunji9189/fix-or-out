import { GAME_HEIGHT, GAME_WIDTH, MAX_ZOOM } from '../config/constants';

/**
 * 창 크기에 맞는 배율 (최대 MAX_ZOOM).
 * 2배 이상 들어가면 정수 배율로 내려서 도트를 선명하게 유지하고,
 * 2배가 안 되는 작은 창에서는 1배로 작게 두지 않고 창에 꽉 차게 소수 배율을 쓴다 (최소 1).
 */
export function computeZoom(winW: number, winH: number): number {
  const fit = Math.min(winW / GAME_WIDTH, winH / GAME_HEIGHT);
  if (fit >= 2) return Math.min(MAX_ZOOM, Math.floor(fit));
  return Math.max(1, Math.floor(fit * 100) / 100);
}
