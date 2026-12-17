import { INBOX_CAPACITY, RANK_BALANCE, RANKS, STATION_COUNTS, type Rank } from '../config/balance';
import { DAY_END_MIN, DAY_START_MIN } from '../core/GameClock';
import { RNG } from '../core/RNG';
import type { Station } from '../model/Task';
import { evaluateDay, type DailyResult } from '../systems/EvaluationSystem';
import { TaskSpawner } from '../systems/TaskSpawner';
import { TaskWorld } from '../systems/TaskStateMachine';

/** 게임 1분 = 0.2초. 사람이 하는 조작 시간을 게임 분으로 환산해 하루를 시뮬레이션한다 (밸런스 검증용). */
export interface Player { walk: number; keyMin: number; handCap: number; idleRate: number }
/** 숙련도별 조작 속도: walk=스테이션 한 번 오가는 시간(게임 분), keyMin=코딩 키 하나 누르는 시간 */
export const PLAYERS: Record<string, Player> = {
  fast: { walk: 5, keyMin: 1.5, handCap: 2, idleRate: 0 },
  avg: { walk: 9, keyMin: 2.5, handCap: 1, idleRate: 0 },
  slow: { walk: 16, keyMin: 4, handCap: 1, idleRate: 0 },
};

export function simulateDay(rank: Rank, day: number, pl: Player, seed: number, interfere = 0): { result: DailyResult; spawned: number } {
  const bal = RANK_BALANCE[rank];
  const sc = STATION_COUNTS[rank];
  const stations: Station[] = [];
  for (let i = 0; i < sc.pc; i++) stations.push({ id: `pc${i}`, kind: 'PC', x: i, y: 0, taskId: null });
  for (let i = 0; i < sc.build; i++) stations.push({ id: `b${i}`, kind: 'BUILD', x: i, y: 1, taskId: null });
  for (let i = 0; i < sc.car; i++) stations.push({ id: `v${i}`, kind: 'VEHICLE', x: i, y: 2, taskId: null });
  const w = new TaskWorld(stations, DAY_START_MIN, { board: 99, gpu: 99, coffee: 0 });
  w.handCap = pl.handCap;
  const rng = new RNG(seed);
  w.rand = () => rng.next();
  const spawner = new TaskSpawner(rng, bal, DAY_START_MIN, rank);
  let spawned = 0;
  let busy = DAY_START_MIN;
  let now = DAY_START_MIN;
  spawned += spawner.update(w, day).length;

  const advance = (to: number): void => {
    while (now < to) { now = Math.min(to, now + 1); w.tick(now); spawned += spawner.update(w, day).length; }
  };

  // 한 번의 행동을 시도해 걸린 시간(게임 분)을 돌려준다. 할 일이 없으면 0.
  const act = (): number => {
    // 1) 손에 든 업무를 올릴 곳에
    for (const h of [...w.hand]) {
      for (const s of stations) {
        if (s.taskId !== null) continue;
        const r = w.pressStation(s);
        if (r.code === 'PLACED' || r.code === 'STARTED') return pl.walk;
      }
      void h;
    }
    // 2) 끝난 단계 회수
    for (const s of stations) {
      const t = w.taskAt(s);
      if (t && t.state === 'STEP_DONE' && w.hand.length < w.handCap) { w.pressStation(s); return pl.walk; }
    }
    // 3) 수동 작업 (코딩/문서/검증)
    for (const s of stations) {
      const t = w.taskAt(s);
      if (!t) continue;
      if (t.state === 'AT_STATION') { w.pressStation(s); return 1; }
      if (t.state === 'IN_PROGRESS') {
        const d = w.stepDef(t);
        if (d.mode === 'mash') { w.typeKey(s, t.typeKey!); return pl.keyMin; }
        if (d.mode === 'hold') { w.hold(s, 1); return 5; } // 1초 홀드 = 게임 5분
      }
    }
    // 4) 새 업무 집기
    if (w.hand.length < w.handCap && w.inbox().length > 0) { w.pressInbox(); return pl.walk; }
    return 0;
  };

  while (now < DAY_END_MIN) {
    if (busy <= now) {
      const cost = act();
      busy = now + (cost || 1);
      if (cost === 0) { advance(now + 1); continue; }
    }
    advance(Math.min(DAY_END_MIN, busy));
  }
  // 상사 개입: 미완료 중 가장 가치 큰 것을 n개 가져간다 (테스트용)
  if (interfere > 0) {
    const act2 = [...w.active].sort((a, b) => b.value - a.value).slice(0, interfere);
    for (const t of act2) w.takeOver(t);
  }
  w.finishDay();
  void INBOX_CAPACITY;
  return { result: evaluateDay({ day, rank, world: w, reputation: 50, streakDays: 0 }), spawned };
}

export function sweep(day: (r: Rank) => number, pl: Player, runs = 30): Record<string, Record<string, number> & { rate: number; spawned: number; taken: number }> {
  const out: Record<string, Record<string, number> & { rate: number; spawned: number; taken: number }> = {};
  for (const rank of RANKS) {
    const g: Record<string, number> = { S: 0, A: 0, B: 0, C: 0, D: 0 };
    let rate = 0, sp = 0, tk = 0;
    for (let i = 0; i < runs; i++) {
      const { result, spawned } = simulateDay(rank, day(rank), pl, 1000 + i);
      g[result.grade]++; rate += result.rate; sp += spawned; tk += result.taken.length;
    }
    out[rank] = { ...g, rate: rate / runs, spawned: sp / runs, taken: tk / runs } as never;
  }
  return out;
}
