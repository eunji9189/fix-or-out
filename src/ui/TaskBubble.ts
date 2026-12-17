import Phaser from 'phaser';
import { ICONS, ICON_COLORS, iconIndex } from '../config/assets';
import { STEP_ICON } from '../config/tasks';
import type { DueZone } from '../systems/TaskStateMachine';
import type { Task } from '../model/Task';

const ZONE_COLOR: Record<DueZone, number> = { green: 0x22c55e, yellow: 0xfacc15, red: 0xef4444 };
/** 남은 비율에 따라 초록 → 노랑 → 빨강으로 이어서 바뀌는 게이지 색 */
export function gaugeColor(ratio: number): number {
  const r = Math.max(0, Math.min(1, ratio));
  const lerp = (a: number, b: number, t: number): number => {
    const ch = (c: number, sh: number): number => (c >> sh) & 0xff;
    const mix = (sh: number): number => Math.round(ch(a, sh) + (ch(b, sh) - ch(a, sh)) * t);
    return (mix(16) << 16) | (mix(8) << 8) | mix(0);
  };
  return r > 0.5 ? lerp(ZONE_COLOR.yellow, ZONE_COLOR.green, (r - 0.5) * 2) : lerp(ZONE_COLOR.red, ZONE_COLOR.yellow, r * 2);
}
export const BUBBLE_W = 13;
export const BUBBLE_H = 12;

/**
 * 업무 말풍선 (PLAN 8.1): [현재 단계 아이콘][due 세로 게이지].
 * 매 프레임 begin() → bubble()/bar() 여러 번 → end() 순서로 다시 그린다.
 */
export class TaskBubbles {
  private g: Phaser.GameObjects.Graphics;
  private pool: Phaser.GameObjects.Image[] = [];
  private used = 0;

  constructor(private scene: Phaser.Scene) {
    this.g = scene.add.graphics().setDepth(600);
  }

  begin(): void { this.g.clear(); this.used = 0; }

  end(): void { for (let i = this.used; i < this.pool.length; i++) this.pool[i].setVisible(false); }

  /**
   * @param ratio due 남은 비율 0~1
   * @param zone  게이지 색 구간
   * @param ready 회수 대기 등 "지금 손대야 함" 강조 (초록 테두리)
   * @param blink 빨강 구간 깜빡임용 (true일 때만 배경 반전)
   */
  bubble(x: number, y: number, task: Task, nextStepIndex: number, ratio: number, zone: DueZone, ready: boolean, blink: boolean): void {
    const g = this.g;
    g.fillStyle(ready ? 0x16a34a : 0x1f2937, 1).fillRect(x - 1, y - 1, BUBBLE_W + 2, BUBBLE_H + 2);
    const step = task.steps[Math.min(nextStepIndex, task.steps.length - 1)];
    // 바탕색 = 그 단계를 처리하는 장소 색 (PC 파랑 / 빌드 주황 / 차량 회색)
    g.fillStyle(blink && zone === 'red' ? 0xfecaca : ICON_COLORS[STEP_ICON[step]], 1).fillRect(x, y, BUBBLE_W, BUBBLE_H);
    // 세로 게이지 (오른쪽 2px, 높이 10)
    g.fillStyle(0x374151, 1).fillRect(x + 10, y + 1, 2, 10);
    const h = Math.max(ratio > 0 ? 1 : 0, Math.round(10 * ratio));
    g.fillStyle(gaugeColor(ratio), 1).fillRect(x + 10, y + 1 + (10 - h), 2, h);
    this.icon(x + 1, y + 2, iconIndex(STEP_ICON[step]));
  }

  /** 스테이션 위 진행 바 (가로 14px) */
  bar(x: number, y: number, frac: number, color = 0x22c55e): void {
    this.g.fillStyle(0x1f2937, 1).fillRect(x, y, 14, 3);
    this.g.fillStyle(color, 1).fillRect(x + 1, y + 1, Math.round(12 * frac), 1);
  }

  private icon(x: number, y: number, frame: number): void {
    let img = this.pool[this.used];
    if (!img) { img = this.scene.add.image(0, 0, ICONS.key, frame).setOrigin(0).setDepth(601); this.pool.push(img); }
    img.setFrame(frame).setPosition(x, y).setVisible(true);
    this.used++;
  }
}
