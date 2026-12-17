import { describe, expect, it } from 'vitest';
import { BOSS_HOME, OFFICE_MAP, OFFICE_START } from '../config/maps/office';
import { RANK_BALANCE, START_BUDGET, TEAM_BUDGET_BASE } from '../config/balance';
import { advanceDay, adjustCart, applyDayResult, applyPurchase, cartTotal, emptyCart, newGameState } from '../core/GameState';
import type { Station } from '../model/Task';
import { BossAI } from '../systems/BossAI';
import { evaluateDay, gradeFor } from '../systems/EvaluationSystem';
import { parseMap, step } from '../systems/Grid';
import { findPath } from '../systems/Pathfinding';
import { TaskWorld } from '../systems/TaskStateMachine';

const map = parseMap(OFFICE_MAP);
const stations = (): Station[] => [
  { id: 'pc1', kind: 'PC', x: 8, y: 2, taskId: null },
  { id: 'b1', kind: 'BUILD', x: 16, y: 2, taskId: null },
  { id: 'v1', kind: 'VEHICLE', x: 20, y: 9, taskId: null },
];
const mkWorld = (): TaskWorld => { const w = new TaskWorld(stations(), 540); w.autoTakeOver = false; return w; };
const INBOX = { x: 2, y: 2 };

describe('Pathfinding', () => {
  it('최단 경로를 찾고 시작 칸은 제외한다', () => {
    const p = findPath(map, { x: 10, y: 1 }, [{ x: 13, y: 1 }], undefined)!;
    expect(p.length).toBe(3);
    expect(p[p.length - 1]).toEqual({ x: 13, y: 1 });
  });
  it('시설을 돌아가고, 막히면 null', () => {
    const p = findPath(map, { x: 12, y: 3 }, [{ x: 12, y: 1 }])!; // PC(12,2)를 우회
    expect(p.length).toBeGreaterThan(2);
    expect(p.every((c) => map.tiles[c.y][c.x] === 'floor')).toBe(true);
    expect(findPath(map, { x: 10, y: 1 }, [{ x: 11, y: 2 }])).toBeNull(); // 목표가 시설 칸
    expect(findPath(map, { x: 10, y: 1 }, [{ x: 13, y: 1 }], () => true)).toBeNull();
  });
  it('이미 목표에 있으면 빈 경로', () => { expect(findPath(map, { x: 1, y: 1 }, [{ x: 1, y: 1 }])).toEqual([]); });
  it('blocked 칸은 지나가지 않는다 (플레이어/NPC)', () => {
    expect(step(map, { x: 5, y: 5 }, 'right', (x, y) => x === 6 && y === 5).moved).toBe(false);
    expect(step(map, { x: 5, y: 5 }, 'right').moved).toBe(true);
  });
});

describe('TaskWorld 에스컬레이션/리소스', () => {
  it('due가 지나도 autoTakeOver=false면 업무는 살아 있고 escalated만 켜진다', () => {
    const w = mkWorld(); const t = w.spawnById('doc', 10);
    const ev = w.tick(540 + 11);
    expect(ev.map((e) => e.type)).toEqual(['ESCALATED']);
    expect(t.escalated).toBe(true); expect(t.state).toBe('SPAWNED');
    expect(w.tick(540 + 20)).toEqual([]); // 중복 이벤트 없음
  });
  it('에스컬레이션된 업무도 완료할 수 있고 정시배수 0.8이 적용된다', () => {
    const w = mkWorld(); const t = w.spawnById('doc', 10); w.pressInbox();
    w.tick(540 + 11); const s = w.stations[0];
    w.pressStation(s); w.pressStation(s); w.hold(s, 5);
    expect(t.state).toBe('COMPLETED'); expect(t.score).toBe(8); expect(w.stats.penalty).toBe(0);
  });
  it('finishDay: 에스컬레이션된 업무는 상사 처리, 그렇지 않은 업무는 미완료로 남는다', () => {
    const w = mkWorld(); const a = w.spawnById('doc', 10); const b = w.spawnById('doc', 1000);
    w.tick(540 + 11); w.finishDay();
    expect(a.state).toBe('TAKEN_OVER'); expect(b.state).toBe('SPAWNED'); expect(w.stats.penalty).toBe(10);
  });
  it('보드/GPU 리소스가 없으면 올릴 수 없고, 있으면 올릴 때 1개 소모', () => {
    const w = new TaskWorld(stations(), 540, { board: 1, gpu: 0, coffee: 0 });
    const t = w.spawnById('bugfix', 5000); t.stepIndex = 1; t.state = 'CARRIED'; w.carried = t; // FLASH
    expect(w.pressStation(w.stations[1]).code).toBe('PLACED'); expect(w.resources.board).toBe(0);
    const t2 = w.spawnById('train', 5000); t2.stepIndex = 0; t2.state = 'CARRIED'; w.carried = t2; // TRAIN
    const r = w.pressStation(w.stations[0]);
    expect(r.code).toBe('NO_RESOURCE'); expect(r.need).toBe('gpu'); expect(w.carried).toBe(t2);
  });
});

describe('BossAI', () => {
  const run = (boss: BossAI, w: TaskWorld, ms: number, player = OFFICE_START, loc = (t: { state: string }) => (t.state === 'SPAWNED' ? INBOX : null)): ReturnType<BossAI['update']> => {
    const all: ReturnType<BossAI['update']> = [];
    for (let t = 0; t < ms; t += 40) all.push(...boss.update(40, { map, world: w, playerPos: player, locate: loc as never }));
    return all;
  };
  it('에스컬레이션이 없으면 자리에 있다', () => {
    const w = mkWorld(); w.spawnById('doc', 1000); const boss = new BossAI(BOSS_HOME);
    run(boss, w, 2000); expect(boss.state).toBe('AT_DESK'); expect(boss.pos).toEqual(BOSS_HOME);
  });
  it('걸어와서 업무를 가져가고(TOOK) 자리로 돌아간다', () => {
    const w = mkWorld(); const t = w.spawnById('doc', 10); w.tick(540 + 11);
    const boss = new BossAI(BOSS_HOME, 100, 300);
    const ev = run(boss, w, 8000);
    expect(ev.map((e) => e.type)).toEqual(['COMING', 'TOOK']);
    expect(t.state).toBe('TAKEN_OVER'); expect(w.stats.penalty).toBe(10);
    expect(boss.state).toBe('AT_DESK'); expect(boss.pos).toEqual(BOSS_HOME);
  });
  it('게이지가 0이 되기 전에 미리 출발해서, 0이 되는 순간(due)에 가져간다', () => {
    const w = mkWorld(); const t = w.spawnById('doc', 40); // due = 540+40
    const boss = new BossAI(BOSS_HOME, 100, 300);
    let took = -1, left = -1;
    for (let ms = 0; ms < 40000 && took < 0; ms += 40) {
      w.tick(540 + ms / 200); // 게임 1분 = 0.2초
      for (const e of boss.update(40, { map, world: w, playerPos: OFFICE_START, locate: (x) => (x.state === 'SPAWNED' ? INBOX : null) })) {
        if (e.type === 'COMING' && left < 0) left = w.now;
        if (e.type === 'TOOK') took = w.now;
      }
    }
    expect(left).toBeGreaterThanOrEqual(540); expect(left).toBeLessThan(t.dueAt); // due 전에 출발
    expect(took).toBeGreaterThanOrEqual(t.dueAt); expect(took).toBeLessThanOrEqual(t.dueAt + 3); // due 직후(0.6초 이내) 바로
  });
  it('도착 전에 플레이어가 끝내면 CANCELED 후 되돌아간다 (마지막 기회)', () => {
    const w = mkWorld(); const t = w.spawnById('doc', 10); w.tick(540 + 11);
    const boss = new BossAI(BOSS_HOME, 100, 300);
    const ev1 = run(boss, w, 1000); expect(boss.state).toBe('WALKING'); expect(ev1[0].type).toBe('COMING');
    t.state = 'COMPLETED'; // 플레이어가 완료
    const ev2 = run(boss, w, 8000);
    expect(ev2.map((e) => e.type)).toEqual(['CANCELED']);
    expect(t.state).toBe('COMPLETED'); expect(boss.pos).toEqual(BOSS_HOME); expect(w.stats.penalty).toBe(0);
  });
  it('여러 건은 오래된 것부터 차례로 처리한다', () => {
    const w = mkWorld(); const a = w.spawnById('doc', 10); const b = w.spawnById('edu', 10); w.tick(540 + 20);
    const boss = new BossAI(BOSS_HOME, 100, 200);
    const ev = run(boss, w, 15000);
    expect(ev.filter((e) => e.type === 'TOOK').map((e) => e.task.id)).toEqual([a.id, b.id]);
  });
  it('플레이어가 들고 있는 업무는 플레이어 옆까지 쫓아온다', () => {
    const w = mkWorld(); const t = w.spawnById('doc', 10); w.pressInbox(); w.tick(540 + 11);
    const player = { x: 22, y: 7 };
    const boss = new BossAI(BOSS_HOME, 100, 300);
    const ev = run(boss, w, 8000, player, (x) => (x.state === 'CARRIED' ? player : null));
    expect(ev.some((e) => e.type === 'TOOK')).toBe(true); expect(t.state).toBe('TAKEN_OVER');
  });
});

describe('EvaluationSystem', () => {
  it('등급 경계 (PLAN 10.1)', () => {
    expect([1.3, 1.29, 1.05, 1.04, 0.85, 0.84, 0.6, 0.59, -1].map(gradeFor)).toEqual(['S', 'A', 'A', 'B', 'B', 'C', 'C', 'D', 'D']);
  });
  it('점수 = 완료 점수 − 상사 처리 가치, 평판은 등급대로 변하고 0~100으로 제한', () => {
    const w = mkWorld();
    const a = w.spawnById('feature', 1000); a.state = 'COMPLETED'; a.score = 170;
    const b = w.spawnById('doc', 10); w.tick(540 + 11); w.finishDay(); // 상사 처리, 가치 10
    const r = evaluateDay({ day: 1, rank: 'RESEARCHER', world: w, reputation: 50, streakDays: 0 });
    expect(r.earned).toBe(170); expect(r.penalty).toBe(5); expect(r.net).toBe(165);
    expect(r.target).toBe(RANK_BALANCE.RESEARCHER.dailyTarget);
    expect(r.grade).toBe("A"); // 165/150 = 110%
    expect(r.repAfter).toBe(53); expect(b.state).toBe('TAKEN_OVER');
    expect(r.completed).toEqual([{ label: '기능개발', amount: 170 }]); expect(r.taken).toEqual([{ label: '문서', amount: -5 }]);
    const hi = evaluateDay({ day: 1, rank: 'RESEARCHER', world: w, reputation: 99, streakDays: 0 });
    expect(hi.repAfter).toBe(100);
  });
  it('연속일: 평판이 진급 기준(연구원 60) 이상이면 +1, 미만이면 0으로 초기화', () => {
    const w = mkWorld(); const a = w.spawnById('feature', 1000); a.state = 'COMPLETED'; a.score = 170;
    expect(evaluateDay({ day: 1, rank: 'RESEARCHER', world: w, reputation: 58, streakDays: 2 }).streakAfter).toBe(3); // 58+3=61
    expect(evaluateDay({ day: 1, rank: 'RESEARCHER', world: w, reputation: 50, streakDays: 2 }).streakAfter).toBe(0); // 53
  });
  it('상사 처리 3건 이상이면 면담, 건당 신뢰 -5', () => {
    const w = mkWorld(); for (let i = 0; i < 3; i++) w.spawnById('doc', 10);
    w.tick(540 + 11); w.finishDay();
    const r = evaluateDay({ day: 1, rank: 'RESEARCHER', world: w, reputation: 50, streakDays: 0 });
    expect(r.interview).toBe(true); expect(r.trustDelta).toBe(-15); expect(r.grade).toBe('D'); expect(r.repAfter).toBe(45);
  });
  it('미완료 업무는 감점도 점수도 없이 목록에만 남는다', () => {
    const w = mkWorld(); w.spawnById('doc', 1000);
    const r = evaluateDay({ day: 1, rank: 'RESEARCHER', world: w, reputation: 50, streakDays: 0 });
    expect(r.unfinished).toEqual(['문서']); expect(r.net).toBe(0);
  });
});

describe('GameState / 구매', () => {
  it('장바구니는 예산을 넘기거나 음수가 되지 않는다', () => {
    let c = emptyCart();
    c = adjustCart(c, 'board', 1, 30_000); expect(c.board).toBe(1);
    c = adjustCart(c, 'board', 1, 30_000); expect(c.board).toBe(1); // 40,000 > 30,000
    c = adjustCart(c, 'coffee', -1, 30_000); expect(c.coffee).toBe(0);
    expect(cartTotal(c)).toBe(20_000);
  });
  it('구매하면 예산이 줄고 재고가 늘어난다', () => {
    const s = newGameState(); const board = s.resources.board;
    const c = adjustCart(emptyCart(), 'board', 2, s.teamBudget);
    applyPurchase(s, c);
    expect(s.teamBudget).toBe(START_BUDGET - 40_000); expect(s.resources.board).toBe(board + 2);
    expect(() => applyPurchase(s, { ...emptyCart(), gpu: 999 })).toThrow();
  });
  it('정산 반영 후 다음 날로 넘어가면 일차+1, 예산 지급', () => {
    const s = newGameState(); const w = mkWorld(); w.resources = { board: 0, gpu: 1, coffee: 2 };
    const r = evaluateDay({ day: 1, rank: 'RESEARCHER', world: w, reputation: s.reputation, streakDays: 0 });
    applyDayResult(s, r, w.resources); advanceDay(s);
    expect(s.day).toBe(2); expect(s.history.length).toBe(1); expect(s.resources.board).toBe(0);
    expect(s.teamBudget).toBe(START_BUDGET + Math.round(TEAM_BUDGET_BASE[s.rank] * (r.grade === 'S' ? 1.5 : r.grade === 'A' ? 1.2 : r.grade === 'B' ? 1 : r.grade === 'C' ? 0.6 : 0))); expect(s.reputation).toBe(r.repAfter);
  });
});
