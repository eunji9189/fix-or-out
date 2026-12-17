import { INBOX_CAPACITY, INITIAL_TASKS, rankIndex, spawnPace, type Rank, type RankBalance } from '../config/balance';
import { TASK_TYPES } from '../config/tasks';
import type { RNG } from '../core/RNG';
import type { Task } from '../model/Task';
import type { TaskWorld } from './TaskStateMachine';

/** 직급 밸런스에 맞춰 업무를 지시함에 생성한다. */
export class TaskSpawner {
  private nextAt: number;
  private started = false;

  constructor(private rng: RNG, private bal: RankBalance, startNow: number, private rank: Rank = 'RESEARCHER') { this.nextAt = startNow; }

  update(world: TaskWorld, day: number): Task[] {
    const out: Task[] = [];
    if (!this.started) {
      this.started = true;
      for (let i = 0; i < INITIAL_TASKS && this.canSpawn(world); i++) out.push(this.spawnOne(world, day));
      this.nextAt = world.now + this.bal.spawnInterval * spawnPace(day);
      return out;
    }
    while (world.now >= this.nextAt && this.canSpawn(world)) {
      out.push(this.spawnOne(world, day));
      this.nextAt += this.bal.spawnInterval * spawnPace(day);
    }
    return out;
  }

  private canSpawn(w: TaskWorld): boolean {
    return w.active.length < this.bal.maxConcurrent && w.inbox().length < INBOX_CAPACITY;
  }

  private spawnOne(world: TaskWorld, day: number): Task {
    const pool = TASK_TYPES.filter((t) => t.minDay <= day && rankIndex(this.rank) >= rankIndex(t.minRank ?? 'RESEARCHER'));
    return world.spawn(this.rng.pickWeighted(pool, (t) => t.weight), this.bal.baseDue);
  }
}
