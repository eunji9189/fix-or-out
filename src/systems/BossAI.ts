import type { Facing } from '../config/assets';
import { GAME_MIN_PER_SEC } from '../core/GameClock';
import type { Task } from '../model/Task';
import { DELTA, type GridMap, type Vec } from './Grid';
import { findPath, neighborsOf } from './Pathfinding';
import type { TaskWorld } from './TaskStateMachine';

export const BOSS_STEP_MS = 240; // 한 칸 이동 시간 (플레이어보다 느리다)
export const BOSS_WORK_MS = 2500; // 업무를 처리하는 시간

export type BossState = 'AT_DESK' | 'WALKING' | 'WORKING' | 'RETURNING';
export type BossEvent =
  | { type: 'COMING'; task: Task } // 자리에서 일어나 출발
  | { type: 'TOOK'; task: Task } // 업무를 가져감
  | { type: 'CANCELED'; task: Task }; // 플레이어가 먼저 끝내서 되돌아감

export interface BossDeps {
  map: GridMap;
  world: TaskWorld;
  playerPos: Vec;
  /** 업무가 지금 있는 칸 (지시함/스테이션/플레이어) */
  locate: (t: Task) => Vec | null;
}

/**
 * 상사 NPC (PLAN 8.3): due가 0이 된 업무를 향해 걸어와서 가져간다.
 * 도착 전에 플레이어가 업무를 끝내면 되돌아간다(마지막 기회). 한 번에 한 건씩 처리한다.
 * 위치는 칸 단위로 이산 이동하고, 화면은 이 위치를 따라 보간한다.
 */
export class BossAI {
  pos: Vec;
  facing: Facing = 'down';
  state: BossState = 'AT_DESK';
  target: Task | null = null;
  private acc = 0;
  private workLeft = 0;

  constructor(public home: Vec, private stepMs = BOSS_STEP_MS, private workMs = BOSS_WORK_MS) { this.pos = { ...home }; }

  update(dtMs: number, d: BossDeps): BossEvent[] {
    const ev: BossEvent[] = [];
    if (this.state === 'WORKING') {
      if (this.target && !d.world.isActive(this.target)) { // 처리 직전에 플레이어가 끝냈다
        ev.push({ type: 'CANCELED', task: this.target });
        this.target = null; this.state = 'RETURNING'; this.acc = 0;
        return ev;
      }
      this.workLeft -= dtMs;
      // 게이지가 다 줄어들(due) 때까지는 업무 옆에서 기다린다
      if (this.workLeft <= 0 && this.target && this.target.escalated) {
        d.world.takeOver(this.target);
        ev.push({ type: 'TOOK', task: this.target });
        this.target = null;
        this.state = 'RETURNING';
        this.acc = 0;
      }
      return ev;
    }

    // 목표가 사라졌다면(플레이어가 완료) 취소하고 다음 목표를 찾는다
    if (this.target && !d.world.isActive(this.target)) {
      ev.push({ type: 'CANCELED', task: this.target });
      this.target = null;
    }
    if (!this.target) {
      const next = this.pickTarget(d);
      if (next) { this.target = next; this.state = 'WALKING'; this.acc = 0; ev.push({ type: 'COMING', task: next }); }
      else if (this.state === 'WALKING') this.state = 'RETURNING';
    }
    if (this.state === 'AT_DESK') return ev;

    this.acc += dtMs;
    if (this.acc < this.stepMs) return ev;
    this.acc = 0;

    const blocked = (x: number, y: number): boolean => x === d.playerPos.x && y === d.playerPos.y;
    if (this.state === 'WALKING' && this.target) {
      const loc = d.locate(this.target);
      if (!loc) return ev;
      const goals = neighborsOf(d.map, loc).filter((g) => !blocked(g.x, g.y));
      if (goals.some((g) => g.x === this.pos.x && g.y === this.pos.y)) {
        this.state = 'WORKING'; this.workLeft = this.workMs; return ev;
      }
      this.moveAlong(findPath(d.map, this.pos, goals, blocked));
    } else if (this.state === 'RETURNING') {
      if (this.pos.x === this.home.x && this.pos.y === this.home.y) { this.state = 'AT_DESK'; return ev; }
      this.moveAlong(findPath(d.map, this.pos, [this.home], blocked));
    }
    return ev;
  }

  /**
   * 마감된 업무, 또는 지금 출발해야 게이지가 0이 되는 순간에 도착하는 업무 중 가장 급한 것.
   * 이동 시간(+처리 시간)만큼 미리 출발해서, 게이지가 다 줄어들면 바로 가져간다.
   */
  private pickTarget(d: BossDeps): Task | null {
    const w = d.world;
    const due = w.escalated()[0];
    if (due) return due;
    const maxLead = 60; // 이보다 먼 미래의 업무는 길찾기도 하지 않는다 (게임 분)
    const soon = w.active.filter((t) => t.dueAt - w.now <= maxLead).sort((a, b) => a.dueAt - b.dueAt);
    for (const t of soon) {
      const loc = d.locate(t);
      if (!loc) continue;
      const path = findPath(d.map, this.pos, neighborsOf(d.map, loc));
      if (!path) continue;
      const lead = (((path.length + 2) * this.stepMs + this.workMs) / 1000) * GAME_MIN_PER_SEC;
      if (w.now >= t.dueAt - lead) return t;
    }
    return null;
  }

  private moveAlong(path: Vec[] | null): void {
    if (!path || path.length === 0) return;
    const n = path[0];
    const dx = n.x - this.pos.x;
    const dy = n.y - this.pos.y;
    this.facing = (Object.keys(DELTA) as Facing[]).find((f) => DELTA[f].x === dx && DELTA[f].y === dy) ?? this.facing;
    this.pos = { x: n.x, y: n.y };
  }
}
