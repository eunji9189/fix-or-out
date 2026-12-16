export const DAY_START_MIN = 9 * 60; // 09:00
export const DAY_END_MIN = 18 * 60; // 18:00
/** 게임 1분 = 실시간 0.2초 (PLAN 5장) → 초당 5분 */
export const GAME_MIN_PER_SEC = 5;

export class GameClock {
  minutes = DAY_START_MIN;

  /** 실시간 dtSec만큼 진행. 퇴근 시각(18:00)에서 멈춘다. */
  advance(dtSec: number): void {
    this.minutes = Math.min(DAY_END_MIN, this.minutes + dtSec * GAME_MIN_PER_SEC);
  }
  get isOver(): boolean { return this.minutes >= DAY_END_MIN; }
}

export function formatClock(minutes: number): string {
  const m = Math.floor(minutes);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}
