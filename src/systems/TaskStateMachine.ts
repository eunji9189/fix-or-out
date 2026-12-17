import {
  BUILD_DECAY_PER_MIN, BUILD_GRACE_MIN, DUE_RED, DUE_YELLOW, MIN_QUALITY, TIME_MULT,
} from '../config/balance';
import { START_STAMINA, STAMINA_DRAIN_HOLD, STAMINA_DRAIN_MASH, STAMINA_EMPTY_SPEED } from '../config/growth';
import { SUB_STEP_MIN } from '../config/subordinates';
import { STEP_DEFS, STEP_RESOURCE, TYPE_BATCH, TYPE_KEYS, taskTypeById } from '../config/tasks';
import type { ResourceKey, Resources } from '../model/Player';
import type { Station, StepDef, StepKind, Task, TaskType } from '../model/Task';

export type ActionCode =
  | 'TOOK' | 'RELEASED' | 'PLACED' | 'STARTED' | 'WORKED' | 'PICKED' | 'SWAPPED' | 'COMPLETED'
  | 'WRONG_KEY' | 'DELEGATED' | 'SUB_CANT' | 'WRONG_STATION' | 'NO_RESOURCE' | 'STATION_BUSY' | 'HANDS_FULL' | 'INBOX_EMPTY' | 'WORKING' | 'NOTHING';
export interface ActionResult { code: ActionCode; task?: Task; need?: ResourceKey }
export interface WorldEvent { type: 'STEP_DONE' | 'ESCALATED' | 'TAKEN_OVER' | 'DISPATCHED'; task: Task }
export type DueZone = 'green' | 'yellow' | 'red';

/** 주행 테스트 미니게임을 전부 피했을 때 줄어드는 시험 시간 비율 */
export const DRIVE_TEST_MAX_SKIP = 0.6;
const ACTIVE =new Set(['SPAWNED', 'CARRIED', 'AT_STATION', 'IN_PROGRESS', 'STEP_DONE']);

/** 업무(Task) 상태 머신 + 스테이션 점유를 관리한다 (PLAN 8.2). 화면/입력과 무관한 순수 로직. */
export class TaskWorld {
  tasks: Task[] = [];
  /** 들고 있는 업무들 (앞쪽이 먼저 든 것) */
  hand: Task[] = [];
  /** 한 번에 들 수 있는 업무 수 (지능 스탯: 선임연구원부터 2) */
  handCap = 1;
  /** 가장 먼저 든 업무 (호환용). 대입하면 손을 그 업무 하나로 바꾼다 */
  get carried(): Task | null { return this.hand[0] ?? null; }
  set carried(t: Task | null) { this.hand = t ? [t] : []; }
  now: number;
  private nextId = 1;
  stats = { completed: 0, taken: 0, score: 0, penalty: 0, delegated: 0 };
  /** 부하별로 오늘 처리한 단계 수 (퇴근 때 숙련도 XP로 반영) */
  subWork: Record<number, number> = {};
  /** 난수 (테스트에서 고정 가능) */
  rand: () => number = Math.random;
  /** 정시 판정 유예(분): 스마트워치 효과 */
  timeGrace = 0;
  /** 수동 작업 체력 소모 배율: 안경 효과 */
  drainMul = 1;
  /** true: due 초과 즉시 상사 처리(테스트용). false: BossAI가 걸어와서 takeOver()를 호출한다. */
  autoTakeOver = true;
  resources: Resources;
  /** 체력: 연타/홀드 작업으로 소모되고, 0이면 작업 속도가 절반이 된다 (PLAN 13장) */
  vitals = { stamina: START_STAMINA, max: START_STAMINA };
  /** 단계별 작업량 배율 (스킬 레벨이 낮춰 준다). 기본 1 */
  amountMul: (kind: StepKind) => number = () => 1;
  /** 업무 분배형 부하: 이 간격(게임 분)마다 업무 한 건을 빈 부하 자리로 나눠 준다. null이면 없음 */
  dispatchEvery: number | null = null;
  private nextDispatch = 0;

  constructor(public stations: Station[], startNow = 0, resources?: Resources) {
    this.now = startNow;
    this.resources = resources ?? { board: 99, gpu: 99, coffee: 0 };
  }

  // ---- 조회 ----
  get active(): Task[] { return this.tasks.filter((t) => ACTIVE.has(t.state)); }
  /** due가 지나 상사가 오는 중인 업무 (오래된 순) */
  escalated(): Task[] { return this.active.filter((t) => t.escalated).sort((a, b) => a.dueAt - b.dueAt); }
  isActive(t: Task): boolean { return ACTIVE.has(t.state); }
  inbox(): Task[] { return this.tasks.filter((t) => t.state === 'SPAWNED').sort((a, b) => a.dueAt - b.dueAt); }
  stationAt(x: number, y: number): Station | undefined { return this.stations.find((s) => s.x === x && s.y === y); }
  taskAt(s: Station): Task | undefined { return s.taskId === null ? undefined : this.tasks.find((t) => t.id === s.taskId); }
  stationOf(t: Task): Station | undefined { return this.stations.find((x) => x.id === t.stationId); }
  stepDef(t: Task): StepDef {
    const kind = t.steps[t.stepIndex];
    const desk = this.stationOf(t);
    if (desk?.kind === 'DESK' && desk.sub) return { station: 'DESK', mode: 'auto', amount: SUB_STEP_MIN[kind] / desk.sub.speed }; // 부하가 처리: 게임 분
    const base = STEP_DEFS[kind];
    const mul = this.amountMul(kind);
    return mul === 1 ? base : { ...base, amount: base.amount * mul };
  }
  /** 수동 작업 효율: 체력이 있으면 1, 바닥나면 절반 */
  private effort(): number { return this.vitals.stamina > 0 ? 1 : STAMINA_EMPTY_SPEED; }
  private drain(n: number): void { this.vitals.stamina = Math.max(0, this.vitals.stamina - n * this.drainMul); }
  isLastStep(t: Task): boolean { return t.stepIndex === t.steps.length - 1; }
  dueRatio(t: Task): number { return Math.max(0, Math.min(1, (t.dueAt - this.now) / (t.dueAt - t.createdAt))); }
  dueZone(t: Task): DueZone { const r = this.dueRatio(t); return r > DUE_YELLOW ? 'green' : r >= DUE_RED ? 'yellow' : 'red'; }
  /** 현재 단계 진행률 0~1 */
  stepProgress(t: Task): number {
    const d = this.stepDef(t);
    return d.amount > 0 ? Math.min(1, t.progress / d.amount) : 0;
  }

  // ---- 생성 ----
  spawn(type: TaskType, baseDue: number): Task {
    const task: Task = {
      id: this.nextId++, typeId: type.id, label: type.label, steps: [...type.steps], stepIndex: 0,
      value: type.value, createdAt: this.now, dueAt: this.now + Math.round(baseDue * type.dueMul),
      state: 'SPAWNED', quality: 1, progress: 0, stationId: null, stepDoneAt: null, score: 0, escalated: false, typeKey: null, typeSeq: [], typeIdx: 0,
    };
    this.tasks.push(task);
    return task;
  }
  spawnById(typeId: string, baseDue: number): Task { return this.spawn(taskTypeById(typeId), baseDue); }

  // ---- 플레이어 행동 ----
  /** 지시함에서 가장 급한 업무를 집어 든다 */
  pressInbox(): ActionResult {
    if (this.hand.length >= this.handCap) return { code: 'HANDS_FULL' };
    const t = this.inbox()[0];
    if (!t) return { code: 'INBOX_EMPTY' };
    t.state = 'CARRIED';
    this.hand.push(t);
    return { code: 'TOOK', task: t };
  }

  /** 들고 있는 업무(가장 최근에 든 것)를 취소하고 지시함에 되돌려 놓는다. 진행 단계는 그대로 유지된다. */
  releaseHeld(): ActionResult {
    const t = this.hand[this.hand.length - 1];
    if (!t) return { code: 'NOTHING' };
    this.drop(t);
    t.state = 'SPAWNED';
    return { code: 'RELEASED', task: t };
  }

  /** 스테이션 앞에서 Space (탭) */
  pressStation(s: Station): ActionResult {
    const t = this.taskAt(s);
    if (!t) {
      if (this.hand.length === 0) return { code: 'NOTHING' };
      // 들고 있는 것 중 이 스테이션에 올릴 수 있는 업무를 먼저 든 순서로 올린다
      let fail: ActionResult | null = null;
      for (const h of this.hand) {
        const why = this.cantPlace(h, s);
        if (!why) return this.place(h, s);
        fail ??= why;
      }
      return fail!;
    }
    switch (t.state) {
      case 'AT_STATION': return this.startWork(t);
      case 'IN_PROGRESS': return { code: 'WORKING', task: t }; // 코딩은 키 입력(typeKey), 문서/검증은 홀드, 나머지는 자동
      case 'STEP_DONE': return this.pickUp(t, s);
      default: return { code: 'NOTHING' };
    }
  }

  /** 코딩 단계: 화면에 나온 키를 눌렀다. 맞으면 진행, 틀리면 체력만 조금 닳는다. */
  typeKey(s: Station, key: string): ActionResult | null {
    const t = this.taskAt(s);
    if (!t || t.state !== 'IN_PROGRESS' || this.stepDef(t).mode !== 'mash' || !t.typeKey) return null;
    const eff = this.effort();
    this.drain(STAMINA_DRAIN_MASH);
    if (key.toUpperCase() !== t.typeKey) return { code: 'WRONG_KEY', task: t };
    t.progress += eff;
    t.typeIdx += 1;
    if (t.typeIdx >= t.typeSeq.length) this.newBatch(t);
    else t.typeKey = t.typeSeq[t.typeIdx];
    return this.checkStepDone(t, s) ?? { code: 'WORKED', task: t };
  }
  /** 키 4개를 한 번에 정해 보여 준다 (연속으로 같은 키는 피함) */
  private newBatch(t: Task): void {
    const seq: string[] = [];
    for (let i = 0; i < TYPE_BATCH; i++) {
      let k = seq[i - 1] ?? null;
      while (k === (seq[i - 1] ?? null)) k = TYPE_KEYS[Math.floor(this.rand() * TYPE_KEYS.length)];
      seq.push(k!);
    }
    t.typeSeq = seq; t.typeIdx = 0; t.typeKey = seq[0];
  }

  /** Space 홀드 중 매 프레임 호출 (hold 방식 단계만 반응) */
  hold(s: Station, dtSec: number): ActionResult | null {
    const t = this.taskAt(s);
    if (!t || t.state !== 'IN_PROGRESS' || this.stepDef(t).mode !== 'hold') return null;
    t.progress += dtSec * this.effort();
    this.drain(STAMINA_DRAIN_HOLD * dtSec);
    return this.checkStepDone(t, s);
  }

  // ---- 시간 ----
  /** 시계가 nowMin이 되도록 진행: 자동 단계 진행 + due 초과 처리 */
  tick(nowMin: number): WorldEvent[] {
    const dt = Math.max(0, nowMin - this.now);
    this.now = nowMin;
    const events: WorldEvent[] = [];
    for (const t of this.tasks) {
      if (t.state !== 'IN_PROGRESS') continue;
      const m = this.stepDef(t).mode;
      if (m !== 'auto' && m !== 'start') continue;
      t.progress += dt;
      const s = this.stations.find((x) => x.id === t.stationId);
      if (s) {
        const r = this.checkStepDone(t, s);
        if (r && r.code !== 'COMPLETED') {
          if (!this.continueWithSub(t, s)) events.push({ type: 'STEP_DONE', task: t });
        }
      }
    }
    if (this.dispatchEvery !== null && this.now >= this.nextDispatch) {
      const d = this.dispatchOne();
      this.nextDispatch = this.now + this.dispatchEvery;
      if (d) events.push({ type: 'DISPATCHED', task: d });
    }
    for (const t of this.tasks) {
      if (!ACTIVE.has(t.state) || t.escalated || this.now < t.dueAt) continue;
      t.escalated = true;
      events.push({ type: 'ESCALATED', task: t });
      if (this.autoTakeOver) { this.takeOver(t); events.push({ type: 'TAKEN_OVER', task: t }); }
    }
    return events;
  }

  // ---- 내부 ----
  /** 이 업무를 이 스테이션에 올릴 수 없으면 그 이유(결과 코드), 올릴 수 있으면 null */
  private cantPlace(t: Task, s: Station): ActionResult | null {
    const kind = t.steps[t.stepIndex];
    if (s.kind === 'DESK') { if (!s.sub || !s.sub.handles(kind)) return { code: 'SUB_CANT', task: t }; }
    else if (this.stepDef(t).station !== s.kind) return { code: 'WRONG_STATION', task: t };
    const need = STEP_RESOURCE[kind];
    if (need && this.resources[need] < 1) return { code: 'NO_RESOURCE', task: t, need };
    return null;
  }

  private drop(t: Task): void { this.hand = this.hand.filter((x) => x !== t); }

  private place(t: Task, s: Station): ActionResult {
    if (s.kind === 'DESK') return this.delegate(t, s);
    const d = this.stepDef(t);
    if (d.station !== s.kind) return { code: 'WRONG_STATION', task: t };
    const need = STEP_RESOURCE[t.steps[t.stepIndex]];
    if (need && this.resources[need] < 1) return { code: 'NO_RESOURCE', task: t, need };
    if (need) this.resources[need] -= 1;
    t.state = 'AT_STATION'; t.stationId = s.id; t.progress = 0; t.stepDoneAt = null;
    s.taskId = t.id;
    this.drop(t);
    if (d.mode === 'auto') t.state = 'IN_PROGRESS';
    else if (d.mode === 'instant') {
      const r = this.checkStepDone(t, s, true) ?? { code: 'PLACED', task: t };
      return r.code === 'WORKED' ? this.pickUp(t, s) : r; // 즉시 단계는 Space 한 번으로 끝내고 바로 다음 단계로 들고 간다
    }
    return { code: 'PLACED', task: t };
  }

  /** 부하 책상에 업무를 맡긴다: 부하가 이 단계를 처리할 수 있어야 하고, 리소스는 똑같이 든다 */
  private delegate(t: Task, s: Station): ActionResult {
    if (!s.sub || !s.sub.handles(t.steps[t.stepIndex])) return { code: 'SUB_CANT', task: t };
    const need = STEP_RESOURCE[t.steps[t.stepIndex]];
    if (need && this.resources[need] < 1) return { code: 'NO_RESOURCE', task: t, need };
    if (need) this.resources[need] -= 1;
    t.state = 'IN_PROGRESS'; t.stationId = s.id; t.progress = 0; t.stepDoneAt = null;
    s.taskId = t.id;
    this.drop(t);
    return { code: 'DELEGATED', task: t };
  }

  /** 분배: 지시함의 급한 업무, 그다음 부하 책상에서 막힌(다음 단계를 그 부하가 못 하는) 업무를 처리 가능한 빈 책상으로 보낸다 */
  private dispatchOne(): Task | null {
    const idle = (kind: StepKind): Station | undefined => this.stations.find((x) => x.kind === 'DESK' && x.sub && x.taskId === null && x.sub.handles(kind));
    const canPay = (kind: StepKind): boolean => { const need = STEP_RESOURCE[kind]; return !need || this.resources[need] >= 1; };
    const go = (t: Task, d: Station): void => {
      const need = STEP_RESOURCE[t.steps[t.stepIndex]];
      if (need) this.resources[need] -= 1;
      t.state = 'IN_PROGRESS'; t.stationId = d.id; t.progress = 0; t.stepDoneAt = null;
      d.taskId = t.id;
    };
    // 비어 있는 컴퓨터(PC): 올리면 바로 끝나는(instant) 단계는 손에 쥐어야 하므로 제외
    const idlePc = (kind: StepKind): Station | undefined =>
      STEP_DEFS[kind].station === 'PC' && STEP_DEFS[kind].mode !== 'instant' ? this.stations.find((x) => x.kind === 'PC' && x.taskId === null) : undefined;
    const toPc = (t: Task, pc: Station): void => {
      const need = STEP_RESOURCE[t.steps[t.stepIndex]];
      if (need) this.resources[need] -= 1;
      t.state = this.stepDef(t).mode === 'auto' ? 'IN_PROGRESS' : 'AT_STATION';
      t.stationId = pc.id; t.progress = 0; t.stepDoneAt = null;
      pc.taskId = t.id;
    };
    for (const t of this.inbox()) {
      const kind = t.steps[t.stepIndex];
      if (!canPay(kind)) continue;
      const d = idle(kind);
      if (d) { go(t, d); return t; } // 부하가 처리할 수 있으면 부하에게
      const pc = idlePc(kind);
      if (pc) { toPc(t, pc); return t; } // 아니면 비어 있는 컴퓨터에 올려 둔다
    }
    for (const s of this.stations) {
      const t = s.kind === 'DESK' ? this.taskAt(s) : undefined;
      if (!t || t.state !== 'STEP_DONE' || this.isLastStep(t)) continue;
      const next = t.steps[t.stepIndex + 1];
      const d = idle(next);
      if (!d || !canPay(next)) continue;
      s.taskId = null; t.stepIndex += 1; t.progress = 0;
      go(t, d); return t;
    }
    return null;
  }

  /** 부하가 단계를 끝냈을 때 다음 단계도 같은 부하가 처리할 수 있으면 회수 없이 바로 이어서 맡는다 */
  private continueWithSub(t: Task, s: Station): boolean {
    if (s.kind !== 'DESK' || !s.sub || t.state !== 'STEP_DONE') return false;
    const next = t.steps[t.stepIndex + 1];
    if (!s.sub.handles(next)) return false;
    const need = STEP_RESOURCE[next];
    if (need && this.resources[need] < 1) return false;
    if (need) this.resources[need] -= 1;
    t.stepIndex += 1; t.state = 'IN_PROGRESS'; t.progress = 0; t.stepDoneAt = null;
    return true;
  }

  /** 차량 시험 미니게임 보상: 피한 비율(0~1)만큼 시험 시간을 최대 DRIVE_TEST_MAX_SKIP까지 줄인다 */
  applyDriveTest(t: Task, ratio: number): number {
    if (t.state !== 'IN_PROGRESS' || t.steps[t.stepIndex] !== 'VEHICLE_TEST') return 0;
    const skip = this.stepDef(t).amount * DRIVE_TEST_MAX_SKIP * Math.max(0, Math.min(1, ratio));
    t.progress += skip;
    return skip;
  }

  private startWork(t: Task): ActionResult {
    t.state = 'IN_PROGRESS';
    const d = this.stepDef(t);
    if (d.mode === 'mash') this.newBatch(t); // 코딩 시작: 첫 키가 정해진다
    return { code: 'STARTED', task: t };
  }

  /** 단계 완료 여부 확인. 완료되면 STEP_DONE 또는 COMPLETED로 전이. */
  private checkStepDone(t: Task, s: Station, force = false): ActionResult | null {
    const d = this.stepDef(t);
    if (!force && t.progress < d.amount) return null;
    if (s.kind === 'DESK' && s.sub) {
      t.quality = Math.min(1.3, t.quality * s.sub.quality); // 부하의 숙련도/사기가 품질에 반영된다
      this.subWork[s.sub.subId] = (this.subWork[s.sub.subId] ?? 0) + 1;
      if (this.isLastStep(t)) this.stats.delegated += 1;
    }
    if (this.isLastStep(t)) { this.complete(t, s); return { code: 'COMPLETED', task: t }; }
    t.state = 'STEP_DONE'; t.stepDoneAt = this.now; t.progress = 0; t.typeKey = null; t.typeSeq = []; t.typeIdx = 0;
    return { code: 'WORKED', task: t };
  }

  private pickUp(t: Task, s: Station): ActionResult {
    if (this.hand.length >= this.handCap) {
      // 손이 가득 찼으면 들고 있는 업무 중 이 자리에 올릴 수 있는 것과 맞바꾼다 (끝난 업무가 자리를 막아 멈추는 것 방지)
      const h = this.hand.find((x) => !this.cantPlace(x, s));
      if (!h) return { code: 'HANDS_FULL' };
      this.drop(h);
      this.pickUp(t, s);
      this.place(h, s);
      return { code: 'SWAPPED', task: t };
    }
    if (s.kind === 'BUILD' && t.steps[t.stepIndex] === 'FLASH' && t.stepDoneAt !== null) {
      const late = this.now - t.stepDoneAt - BUILD_GRACE_MIN; // 빌드 늦게 회수 → 품질 하락
      if (late > 0) t.quality = Math.max(MIN_QUALITY, t.quality - late * BUILD_DECAY_PER_MIN);
    }
    s.taskId = null; t.stationId = null; t.stepIndex += 1; t.progress = 0; t.stepDoneAt = null;
    t.state = 'CARRIED';
    this.hand.push(t);
    return { code: 'PICKED', task: t };
  }

  private complete(t: Task, s: Station): void {
    const r = Math.max(0, Math.min(1, (t.dueAt - this.now + this.timeGrace) / (t.dueAt - t.createdAt)));
    const mult = r > DUE_YELLOW ? TIME_MULT.early : r >= DUE_RED ? TIME_MULT.normal : TIME_MULT.late;
    t.score = Math.round(t.value * t.quality * mult);
    t.state = 'COMPLETED'; t.typeKey = null; t.typeSeq = []; t.typeIdx = 0;
    s.taskId = null; t.stationId = null;
    this.stats.completed += 1; this.stats.score += t.score;
  }

  /** 개발용: 아직 끝나지 않은 모든 업무를 곧바로 완료 처리한다 (정시 배수 x1.2 가정) */
  devCompleteAll(): number {
    let n = 0;
    for (const t of [...this.active]) {
      const s = this.stations.find((x) => x.id === t.stationId);
      if (s) s.taskId = null;
      this.drop(t);
      t.stationId = null; t.typeKey = null; t.state = 'COMPLETED'; t.stepIndex = t.steps.length - 1;
      t.score = Math.round(t.value * t.quality * TIME_MULT.early);
      this.stats.completed += 1; this.stats.score += t.score; n += 1;
    }
    return n;
  }

  /** 퇴근: 상사가 오던 중인 업무는 모두 상사가 처리한 것으로 확정 (PLAN 5장) */
  finishDay(): void { for (const t of this.escalated()) this.takeOver(t); }

  /** 상사가 대신 처리. 감점 = 업무 가치 */
  takeOver(t: Task): void {
    t.state = 'ESCALATED';
    this.drop(t);
    const s = this.stations.find((x) => x.id === t.stationId);
    if (s) s.taskId = null;
    t.stationId = null;
    t.state = 'TAKEN_OVER';
    this.stats.taken += 1; this.stats.penalty += t.value;
  }

  get dayScore(): number { return this.stats.score - this.stats.penalty; }
}
