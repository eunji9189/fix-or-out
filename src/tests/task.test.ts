import { describe, expect, it } from 'vitest';
import { RANK_BALANCE } from '../config/balance';
import { TASK_TYPES } from '../config/tasks';
import { RNG } from '../core/RNG';
import type { Station } from '../model/Task';
import { TaskSpawner } from '../systems/TaskSpawner';
import { DRIVE_TEST_MAX_SKIP, TaskWorld } from '../systems/TaskStateMachine';

const mk = (): TaskWorld => {
  const st: Station[] = [
    { id: 'pc1', kind: 'PC', x: 0, y: 0, taskId: null }, { id: 'pc2', kind: 'PC', x: 1, y: 0, taskId: null },
    { id: 'b1', kind: 'BUILD', x: 2, y: 0, taskId: null }, { id: 'v1', kind: 'VEHICLE', x: 3, y: 0, taskId: null },
  ];
  return new TaskWorld(st, 540);
};
const S = (w: TaskWorld, id: string): Station => w.stations.find((s) => s.id === id)!;

describe('즉시 단계 자동 회수', () => {
  it('커밋(즉시 단계)은 Space 한 번으로 끝나고 바로 다음 단계로 들고 간다', () => {
    const w = mk(); const t = w.spawnById('release', 1000); w.resources.board = 9;
    w.pressInbox();
    expect(w.pressStation(S(w, 'pc1')).code).toBe('PICKED');
    expect(t.stepIndex).toBe(1); expect(t.state).toBe('CARRIED'); expect(w.carried).toBe(t);
  });
});

describe('들기 교체 / 지능(동시에 들 업무 수)', () => {
  const carryAt = (w: TaskWorld, typeId: string, stepIndex: number) => {
    const t = w.spawnById(typeId, 5000); t.stepIndex = stepIndex; t.state = 'CARRIED'; w.hand.push(t); return t;
  };
  it('빌드가 끝나 자리를 막고 있어도, 빌드 업무를 들고 있으면 맞바꿔서 교착이 풀린다', () => {
    const w = mk(); w.resources.board = 9;
    const a = w.spawnById('bugfix', 5000); a.stepIndex = 1; a.state = 'CARRIED'; w.carried = a;
    w.pressStation(S(w, 'b1')); w.tick(540 + 40); expect(a.state).toBe('STEP_DONE');
    const b = carryAt(w, 'bugfix', 1); // 다음 빌드 업무를 이미 들었다 (손 1칸)
    expect(w.pressStation(S(w, 'b1')).code).toBe('SWAPPED');
    expect(b.state).toBe('IN_PROGRESS'); expect(S(w, 'b1').taskId).toBe(b.id);
    expect(w.carried).toBe(a); expect(a.state).toBe('CARRIED'); expect(w.hand).toHaveLength(1);
  });
  it('들고 있는 업무를 올릴 수 없는 자리면 교체하지 않고 HANDS_FULL', () => {
    const w = mk();
    const a = w.spawnById('bugfix', 5000); a.stepIndex = 1; a.state = 'CARRIED'; w.carried = a;
    w.pressStation(S(w, 'b1')); w.tick(540 + 40);
    carryAt(w, 'doc', 0); // 손: doc만 (PC 단계)
    expect(w.pressStation(S(w, 'b1')).code).toBe('HANDS_FULL');
    expect(a.state).toBe('STEP_DONE');
  });
  it('handCap 2면 두 개를 들고, 세 번째는 못 든다', () => {
    const w = mk(); w.handCap = 2; w.spawnById('doc', 180); w.spawnById('doc', 180); w.spawnById('doc', 180);
    expect(w.pressInbox().code).toBe('TOOK'); expect(w.pressInbox().code).toBe('TOOK');
    expect(w.hand).toHaveLength(2); expect(w.pressInbox().code).toBe('HANDS_FULL');
  });
  it('두 개를 들고 있으면 스테이션 종류에 맞는 업무를 올린다', () => {
    const w = mk(); w.handCap = 2;
    const doc = carryAt(w, 'doc', 0); const build = carryAt(w, 'bugfix', 1);
    expect(w.pressStation(S(w, 'b1')).task).toBe(build);
    expect(w.pressStation(S(w, 'pc1')).task).toBe(doc);
    expect(w.hand).toHaveLength(0);
  });
});

describe('TaskWorld 상태 머신', () => {
  it('지시함에서 집으면 CARRIED, 손이 차 있으면 못 집는다', () => {
    const w = mk(); w.spawnById('doc', 180); w.spawnById('doc', 180);
    expect(w.pressInbox().code).toBe('TOOK');
    expect(w.carried?.state).toBe('CARRIED');
    expect(w.pressInbox().code).toBe('HANDS_FULL');
  });
  it('들고 있는 업무를 취소하면 지시함으로 돌아가고 다시 집을 수 있다', () => {
    const w = mk(); const t = w.spawnById('doc', 180);
    w.pressInbox();
    expect(w.releaseHeld().code).toBe('RELEASED');
    expect(t.state).toBe('SPAWNED'); expect(w.hand).toHaveLength(0); expect(w.inbox()).toContain(t);
    expect(w.pressInbox().task).toBe(t);
  });
  it('빈손으로 취소하면 NOTHING', () => { expect(mk().releaseHeld().code).toBe('NOTHING'); });
  it('빈 지시함은 INBOX_EMPTY', () => { expect(mk().pressInbox().code).toBe('INBOX_EMPTY'); });
  it('가장 due가 급한 업무부터 집는다', () => {
    const w = mk(); const a = w.spawnById('bugfix', 180); const b = w.spawnById('doc', 180);
    expect(w.pressInbox().task?.id).toBe(b.id); expect(a.state).toBe('SPAWNED');
  });
  it('단계에 맞지 않는 스테이션에는 못 올린다', () => {
    const w = mk(); w.spawnById('doc', 180); w.pressInbox();
    expect(w.pressStation(S(w, 'b1')).code).toBe('WRONG_STATION');
    expect(w.carried).not.toBeNull();
  });
  it('mash 단계: 올리기 → 연타 → 단계 완료 → 회수 → 마지막 단계 COMPLETED', () => {
    const w = mk(); const t = w.spawnById('feature', 180); // CODE(키 입력 4) → COMMIT(instant)
    w.pressInbox();
    expect(w.pressStation(S(w, 'pc1')).code).toBe('PLACED');
    expect(t.state).toBe('AT_STATION');
    expect(w.pressStation(S(w, 'pc1')).code).toBe('STARTED');
    expect(t.state).toBe('IN_PROGRESS');
    expect(t.typeKey).toMatch(/^[A-Z]$/);
    expect(w.pressStation(S(w, 'pc1')).code).toBe('WORKING'); // Space 연타로는 코딩이 진행되지 않는다
    expect(t.progress).toBe(0);
    const wrong = t.typeKey === 'A' ? 'S' : 'A';
    expect(w.typeKey(S(w, 'pc1'), wrong)?.code).toBe('WRONG_KEY');
    expect(t.progress).toBe(0);
    for (let i = 0; i < 4; i++) w.typeKey(S(w, 'pc1'), t.typeKey!.toLowerCase());
    expect(t.state).toBe('STEP_DONE');
    expect(w.pressStation(S(w, 'pc1')).code).toBe('PICKED');
    expect(t.stepIndex).toBe(1);
    expect(S(w, 'pc1').taskId).toBeNull();
    expect(w.pressStation(S(w, 'pc2')).code).toBe('COMPLETED'); // COMMIT instant + 마지막
    expect(t.state).toBe('COMPLETED');
    expect(t.score).toBe(Math.round(20 * 1 * 1.2));
    expect(w.stats.completed).toBe(1);
    expect(S(w, 'pc2').taskId).toBeNull();
  });
  it('hold 단계는 누른 시간(초)으로 진행된다', () => {
    const w = mk(); const t = w.spawnById('doc', 180); w.pressInbox(); w.pressStation(S(w, 'pc1')); w.pressStation(S(w, 'pc1'));
    expect(t.state).toBe('IN_PROGRESS');
    w.hold(S(w, 'pc1'), 1.0); expect(t.state).toBe('IN_PROGRESS');
    expect(w.hold(S(w, 'pc1'), 3.1)?.code).toBe('COMPLETED');
    expect(t.state).toBe('COMPLETED');
  });
  it('auto 단계는 올리면 시계가 흐르며 자동 진행된다', () => {
    const w = mk(); const t = w.spawnById('edu', 180); w.pressInbox(); w.pressStation(S(w, 'pc1'));
    expect(t.state).toBe('IN_PROGRESS');
    w.tick(540 + 34); expect(t.state).toBe('IN_PROGRESS');
    w.tick(540 + 36); expect(t.state).toBe('COMPLETED');
  });
  it('로깅은 올려만 두면 Space를 다시 안 눌러도 자동 진행된다', () => {
    const w = mk(); const t = w.spawnById('logging', 180); w.pressInbox();
    expect(w.pressStation(S(w, 'v1')).code).toBe('PLACED');
    expect(t.state).toBe('IN_PROGRESS');
    w.tick(540 + 36); expect(t.state).toBe('STEP_DONE');
  });
  it('start 단계(차량 시험)는 Space로 시작해야 자동 진행된다', () => {
    const w = mk(); const t = w.spawnById('bugfix', 1000);
    t.stepIndex = 2; t.state = 'CARRIED'; w.carried = t; // VEHICLE_TEST 단계로 점프
    expect(w.pressStation(S(w, 'v1')).code).toBe('PLACED');
    w.tick(540 + 100); expect(t.state).toBe('AT_STATION'); // 시작 전에는 안 흐름
    w.pressStation(S(w, 'v1'));
    w.tick(540 + 100 + 41); expect(t.state).toBe('STEP_DONE');
  });
  it('빌드를 늦게 회수하면 품질이 떨어진다 (유예 30분)', () => {
    const w = mk(); const t = w.spawnById('bugfix', 1000);
    t.stepIndex = 1; t.state = 'CARRIED'; w.carried = t; // FLASH 단계로 점프
    w.pressStation(S(w, 'b1')); w.tick(540 + 40); expect(t.state).toBe('STEP_DONE');
    w.tick(540 + 40 + 30); w.pressStation(S(w, 'b1'));
    expect(t.quality).toBe(1); // 유예 내 회수
    const t2 = w.spawnById('bugfix', 1000); t2.stepIndex = 1; t2.state = 'CARRIED'; w.carried = t2;
    w.pressStation(S(w, 'b1')); w.tick(w.now + 40); w.tick(w.now + 60);
    w.pressStation(S(w, 'b1'));
    expect(t2.quality).toBeCloseTo(1 - (60 - 30) * 0.005, 5); // 완료 후 60분 방치 - 유예 30분
  });
  it('품질 하한은 0.6', () => {
    const w = mk(); const t = w.spawnById('bugfix', 100000);
    t.stepIndex = 1; t.state = 'CARRIED'; w.carried = t;
    w.pressStation(S(w, 'b1')); w.tick(w.now + 40); w.tick(w.now + 1000); w.pressStation(S(w, 'b1'));
    expect(t.quality).toBe(0.6);
  });
  it('due 초과 시 어느 상태든 TAKEN_OVER, 스테이션/손이 비고 감점된다', () => {
    const w = mk(); const t = w.spawnById('feature', 100); // due = 540 + 130
    w.pressInbox(); w.pressStation(S(w, 'pc1'));
    const ev = w.tick(540 + 131);
    expect(ev.some((e) => e.type === 'TAKEN_OVER')).toBe(true);
    expect(t.state).toBe('TAKEN_OVER');
    expect(S(w, 'pc1').taskId).toBeNull();
    expect(w.stats.penalty).toBe(20);
    const t2 = w.spawnById('doc', 10); w.pressInbox();
    w.tick(w.now + 20); expect(w.carried).toBeNull(); expect(t2.state).toBe('TAKEN_OVER');
    const t3 = w.spawnById('doc', 10); w.tick(w.now + 20); expect(t3.state).toBe('TAKEN_OVER'); // 지시함 대기 중에도
  });
  it('due 구간과 정시배수', () => {
    const w = mk(); const t = w.spawnById('doc', 100); // 540..640
    expect(w.dueZone(t)).toBe('green');
    w.tick(540 + 60); expect(w.dueZone(t)).toBe('yellow');
    w.tick(540 + 85); expect(w.dueZone(t)).toBe('red');
    w.pressInbox(); w.pressStation(S(w, 'pc1')); w.pressStation(S(w, 'pc1')); w.hold(S(w, 'pc1'), 5);
    expect(t.score).toBe(Math.round(10 * 0.8));
  });
});

describe('TaskSpawner', () => {
  const bal = RANK_BALANCE.RESEARCHER;
  it('시작 시 초기 업무를 깔고, 동시 업무 최대치를 넘기지 않는다', () => {
    const w = mk(); const sp = new TaskSpawner(new RNG(1), bal, 540);
    expect(sp.update(w, 3).length).toBe(2);
    for (let m = 1; m <= 540; m++) { w.tick(540 + m); sp.update(w, 3); w.tasks.filter((t) => t.state === 'SPAWNED').length; if (w.active.length > bal.maxConcurrent) throw new Error('초과'); }
  });
  it('초기 업무도 동시 업무 최대치를 넘기지 않는다', () => {
    const w = mk(); const sp = new TaskSpawner(new RNG(1), { ...bal, maxConcurrent: 1 }, 540);
    expect(sp.update(w, 3).length).toBe(1);
  });
  it('생성 간격마다 하나씩 생성된다', () => {
    const w = mk(); const sp = new TaskSpawner(new RNG(1), { ...bal, maxConcurrent: 99 }, 540);
    sp.update(w, 3); w.tick(540 + 59); expect(sp.update(w, 3).length).toBe(0);
    w.tick(540 + 60); expect(sp.update(w, 3).length).toBe(1);
  });
  it('minDay 이전에는 해당 유형이 나오지 않는다', () => {
    const w = mk(); const sp = new TaskSpawner(new RNG(7), { ...bal, maxConcurrent: 999, spawnInterval: 1 }, 540);
    for (let m = 0; m < 300; m++) { w.tick(540 + m); sp.update(w, 1); w.tasks.forEach((t) => { if (w.inbox().length > 3) t.state = 'COMPLETED'; }); }
    const day1 = new Set(TASK_TYPES.filter((t) => t.minDay <= 1).map((t) => t.id));
    expect(w.tasks.length).toBeGreaterThan(5);
    expect(w.tasks.every((t) => day1.has(t.typeId))).toBe(true);
  });
  it('같은 시드면 같은 결과', () => {
    const a = new RNG(42), b = new RNG(42);
    expect([a.next(), a.next()]).toEqual([b.next(), b.next()]);
  });
});

describe('차량 시험 주행 테스트 미니게임 보상', () => {
  const start = (): { w: TaskWorld; t: ReturnType<TaskWorld['spawnById']> } => {
    const w = mk(); const t = w.spawnById('bugfix', 5000); t.stepIndex = 2; t.state = 'CARRIED'; w.hand.push(t);
    w.pressStation(S(w, 'v1')); expect(w.pressStation(S(w, 'v1')).code).toBe('STARTED');
    return { w, t };
  };
  it('전부 피하면 시험 시간이 최대 비율만큼 줄어 더 빨리 끝난다', () => {
    const { w, t } = start();
    const skip = w.applyDriveTest(t, 1);
    expect(skip).toBeCloseTo(40 * DRIVE_TEST_MAX_SKIP);
    w.tick(540 + 40 * (1 - DRIVE_TEST_MAX_SKIP)); expect(t.state).toBe('STEP_DONE');
  });
  it('하나도 못 피하면 단축이 없고, 비율은 0~1로 제한된다', () => {
    const { w, t } = start();
    expect(w.applyDriveTest(t, 0)).toBe(0);
    expect(w.applyDriveTest(t, 5)).toBeCloseTo(40 * DRIVE_TEST_MAX_SKIP);
  });
  it('차량 시험 단계가 아니면 아무 일도 없다', () => {
    const w = mk(); const t = w.spawnById('doc', 5000);
    expect(w.applyDriveTest(t, 1)).toBe(0);
  });
});
