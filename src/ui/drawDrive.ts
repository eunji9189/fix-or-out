import { DRIVE_CAR_Y, type DriveGame } from '../systems/EventSystem';
import type { ScreenCanvas } from './ScreenCanvas';

/** 왼쪽 위 목표/현재 표시 (회피 · 충돌 목표는 주행마다 랜덤) */
export function drawDriveHud(c: ScreenCanvas, g: DriveGame): void {
  c.text(`목표  회피 ${g.goalAvoid} / 충돌 ${g.goalHits}`, 16, 40, '#facc15');
  c.text(`현재  회피 ${g.passed} / 충돌 ${g.hits}`, 16, 56, g.passed > g.goalAvoid || g.hits > g.goalHits ? '#f87171' : '#e5e7eb');
}

/** 장애물 피하기 도로 화면 (차고지 시연 주행과 차량 시험 미니게임이 같이 쓴다) */
export function drawDriveRoad(c: ScreenCanvas, g: DriveGame, time: number, carColor: string): void {
  const RX = 150, RW = 180, RY = 36, RH = 206, LW = RW / 3;
  c.rect(RX, RY, RW, RH, '#374151');
  const off = Math.floor((time / 6) % 20);
  for (let i = 1; i < 3; i++) for (let y = RY - 20 + off; y < RY + RH; y += 20) if (y >= RY && y + 10 <= RY + RH) c.rect(RX + i * LW - 1, y, 2, 10, '#e5e7eb');
  for (const o of g.obstacles) {
    const y = RY + Math.round(o.y * RH);
    if (y >= RY && y + 20 <= RY + RH) c.rect(RX + o.lane * LW + 14, y, 32, 20, o.resolved ? '#7c2d12' : '#f97316');
  }
  const carY = RY + Math.round(DRIVE_CAR_Y * RH);
  c.rect(RX + g.lane * LW + 17, carY - 10, 26, 34, carColor).rect(RX + g.lane * LW + 21, carY - 4, 18, 8, '#bfdbfe');
}
