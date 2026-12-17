import { describe, expect, it } from 'vitest';
import { BUDGET_GRADE_MUL, TEAM_BUDGET_BASE, type Grade } from '../config/balance';
import { EFFECT_CAP, ITEMS } from '../config/items';
import { PARTY_COST, SUB_TIER, SUB_TIERS, SUB_TO } from '../config/subordinates';
import { advanceDay, newGameState, type GameState } from '../core/GameState';
import type { Station } from '../model/Task';
import { applyActivity, blockedReason } from '../systems/ActivitySystem';
import { budgetPayout } from '../systems/EconomySystem';
import { applyWeeklyResult, buildQuiz, answerQuiz, lateMinute, quizDone } from '../systems/EventSystem';
import { amountMulFor, promotionStatus, settleDay } from '../systems/ProgressionSystem';
import {
  addSubWork, dispatchEveryFor, dispatcherBlockedReason, fireDispatcher, hireDispatcher, dueBonusFor, fire, hire, hireBlockedReason, lowMorale, praise, subInfo, subLevel, toFor,
} from '../systems/SubordinateSystem';
import { TaskWorld } from '../systems/TaskStateMachine';
import { buyBlockedReason, buyItem, equipEffects, equipItem, isEquipped, toggleEquip, tryOnItem } from '../systems/WardrobeSystem';
import { evaluateDay } from '../systems/EvaluationSystem';
import { RNG } from '../core/RNG';

const senior = (): GameState => { const s = newGameState(); s.rank = 'SENIOR'; s.day = 8; s.teamBudget = 10_000_000; return s; };
const lead = (): GameState => { const s = newGameState(); s.rank = 'TEAM_LEAD'; s.day = 300; s.teamBudget = 20_000_000; s.money = 10_000_000; return s; };
const principal = (): GameState => { const s = newGameState(); s.rank = 'PRINCIPAL'; s.day = 130; s.teamBudget = 10_000_000; s.money = 10_000_000; return s; };

describe('팀 예산: 전날 등급 연동', () => {
  it('등급 배수: S 1.5 / A 1.2 / B 1 / C 0.6 / D 0', () => {
    const base = TEAM_BUDGET_BASE.RESEARCHER;
    expect(budgetPayout('RESEARCHER', 'S').amount).toBe(base * 1.5);
    expect(budgetPayout('RESEARCHER', 'B').amount).toBe(base);
    expect(budgetPayout('RESEARCHER', 'C').amount).toBe(Math.round(base * 0.6));
    expect(budgetPayout('RESEARCHER', 'D').amount).toBe(0);
  });
  it('D등급이면 다음 날 팀 예산이 한 푼도 들어오지 않는다', () => {
    for (const g of ['S', 'A', 'B', 'C', 'D'] as Grade[]) {
      const s = newGameState();
      s.history.push({ day: 1, rank: 'RESEARCHER', grade: g } as never);
      const before = s.teamBudget;
      advanceDay(s);
      expect(s.teamBudget - before).toBe(Math.round(TEAM_BUDGET_BASE.RESEARCHER * BUDGET_GRADE_MUL[g]));
    }
  });
  it('기본 지급액은 직급이 오를수록 커진다', () => {
    expect(TEAM_BUDGET_BASE.PRINCIPAL).toBeGreaterThan(TEAM_BUDGET_BASE.SENIOR);
    expect(TEAM_BUDGET_BASE.DIVISION_HEAD).toBeGreaterThan(TEAM_BUDGET_BASE.DIRECTOR);
  });
  it('정산에 내일 지급액이 담긴다', () => {
    const s = newGameState();
    const w = new TaskWorld([], 540);
    const r = evaluateDay({ day: 1, rank: 'RESEARCHER', world: w, reputation: 50, streakDays: 0 });
    const st = settleDay(s, r, w);
    expect(r.grade).toBe('D');
    expect(st.budget.amount).toBe(0);
  });
  it('완료한 업무 수만큼 지능 XP가 쌓인다 (선임연구원부터)', () => {
    const run = (rank: 'RESEARCHER' | 'SENIOR') => {
      const s = newGameState(); s.rank = rank;
      const w = new TaskWorld([], 540);
      for (let i = 0; i < 3; i++) w.spawnById('doc', 100).state = 'COMPLETED';
      const r = evaluateDay({ day: 1, rank, world: w, reputation: 50, streakDays: 0 });
      return { s, st: settleDay(s, r, w) };
    };
    const a = run('SENIOR'); expect(a.s.intelXp).toBe(3); expect(a.st.intelGain).toBe(3);
    expect(run('RESEARCHER').s.intelXp).toBe(0);
  });
});

describe('업무 분배 담당: 컴퓨터로도 나눠 준다', () => {
  it('부하가 못 하는 PC 단계 업무는 비어 있는 컴퓨터에 올려 둔다', () => {
    const pc: Station = { id: 'pc1', kind: 'PC', x: 0, y: 0, taskId: null };
    const w = new TaskWorld([pc], 540); w.dispatchEvery = 10; w.autoTakeOver = false;
    const t = w.spawnById('doc', 1000);
    w.tick(540 + 10);
    expect(t.state).toBe('AT_STATION'); expect(pc.taskId).toBe(t.id); expect(w.inbox()).toHaveLength(0);
    const t2 = w.spawnById('doc', 1000); w.tick(540 + 20); expect(t2.state).toBe('SPAWNED'); // 빈 컴퓨터가 없다
  });
});

describe('부하 채용: TO와 도입비', () => {
  it('연구원은 TO 0이라 채용할 수 없다', () => {
    const s = newGameState();
    expect(toFor(s)).toBe(0);
    expect(hireBlockedReason(s, 'INTERN')).toMatch(/부하직원이 없습니다/);
  });
  it('선임은 2년차부터 TO 1', () => {
    const s = senior(); s.day = 5;
    expect(toFor(s)).toBe(0);
    expect(hireBlockedReason(s, 'INTERN')).toMatch(/2년차/);
    s.day = 8;
    expect(toFor(s)).toBe(1);
    expect(hireBlockedReason(s, 'INTERN')).toBeNull();
  });
  it('채용하면 팀 예산에서 도입비를 한 번 내고, 개인 돈은 그대로다', () => {
    const s = senior(); s.money = 777;
    const before = s.teamBudget;
    const u = hire(s, 'INTERN', 'dev');
    expect(s.teamBudget).toBe(before - SUB_TIER.INTERN.fee);
    expect(s.money).toBe(777);
    expect(s.subs).toHaveLength(1);
    expect(u.morale).toBe(70);
  });
  it('TO가 가득 차면 못 뽑는다', () => {
    const s = senior(); hire(s, 'INTERN', 'dev');
    expect(hireBlockedReason(s, 'INTERN')).toMatch(/TO/);
    expect(() => hire(s, 'INTERN', 'doc')).toThrow();
  });
  it('팀 예산이 모자라면 못 뽑는다 (예산이 0이면 AI/인턴 모두 불가)', () => {
    const s = senior(); s.teamBudget = SUB_TIER.INTERN.fee - 1;
    expect(hireBlockedReason(s, 'INTERN')).toMatch(/예산/);
  });
  it('직급이 낮으면 높은 등급은 못 뽑는다', () => {
    const s = senior();
    expect(hireBlockedReason(s, 'SENIOR')).toMatch(/파트장/);
  });
  it('AI 부하는 다른 모든 등급보다 훨씬 비싸다 (최고급)', () => {
    const others = SUB_TIERS.filter((t) => t !== 'AI').map((t) => SUB_TIER[t].fee);
    expect(SUB_TIER.AI.fee).toBeGreaterThanOrEqual(2_000_000);
    expect(SUB_TIER.AI.fee).toBeGreaterThan(Math.max(...others) * 1.5);
    const s = principal();
    const u = hire(s, 'AI', 'ai');
    expect(u.morale).toBe(100);
    expect(() => hire(s, 'AI', 'dev')).toThrow(); // 타입 불일치
  });
  it('내보내도 도입비는 돌려받지 못한다', () => {
    const s = senior(); const u = hire(s, 'INTERN', 'dev');
    const after = s.teamBudget;
    fire(s, u.id);
    expect(s.subs).toHaveLength(0);
    expect(s.teamBudget).toBe(after);
  });
  it('TO 표는 직급이 오를수록 늘어난다', () => {
    expect(SUB_TO.TEAM_LEAD.to).toBeGreaterThan(SUB_TO.PART_LEAD.to);
    expect(SUB_TO.DIVISION_HEAD.to).toBeLessThanOrEqual(14); // 맵의 부하 자리 수
  });
  it('책임 → 파트장 진급 조건: 부하 1명이 필요하고 더는 막혀 있지 않다', () => {
    const s = principal(); s.streakDays = 5;
    const before = promotionStatus(s);
    expect(before.checks.some((c) => c.label.includes('부하') && !c.ok)).toBe(true);
    expect(before.ready).toBe(false);
    hire(s, 'INTERN', 'dev');
    expect(promotionStatus(s).ready).toBe(true);
  });
});

describe('부하 사기와 숙련도', () => {
  it('하루가 지나면 사기 -5, AI는 그대로', () => {
    const s = principal(); const a = hire(s, 'INTERN', 'dev'); const b = hire(s, 'AI', 'ai');
    advanceDay(s);
    expect(a.morale).toBe(65); expect(b.morale).toBe(100);
  });
  it('칭찬은 하루 한 번 사기 +10, AI는 받지 않는다', () => {
    const s = principal(); const a = hire(s, 'INTERN', 'dev'); const b = hire(s, 'AI', 'ai');
    expect(praise(s, a.id)).toBe('ok'); expect(a.morale).toBe(80);
    expect(praise(s, a.id)).toBe('done'); expect(a.morale).toBe(80);
    expect(praise(s, b.id)).toBe('ai');
    advanceDay(s);
    expect(praise(s, a.id)).toBe('ok');
  });
  it('회식: 부하가 있어야 하고, 개인 돈 10만원 + 다음 날 체력 -10, 사기 +20', () => {
    const s = principal();
    expect(blockedReason(s, 'party')).toMatch(/부하직원/);
    const a = hire(s, 'INTERN', 'dev'); a.morale = 50;
    const money = s.money; s.stamina = 100;
    expect(blockedReason(s, 'party')).toBeNull();
    applyActivity(s, 'party');
    expect(a.morale).toBe(70); expect(s.money).toBe(money - PARTY_COST); expect(s.stamina).toBe(90);
    s.money = 0;
    expect(blockedReason(s, 'party')).toMatch(/돈/);
  });
  it('사기가 낮으면 느리고 품질이 떨어진다', () => {
    const s = lead(); const a = hire(s, 'SENIOR', 'dev');
    const ok = subInfo(a);
    a.morale = 30;
    expect(lowMorale(a)).toBe(true);
    const low = subInfo(a);
    expect(low.speed).toBeLessThan(ok.speed); expect(low.quality).toBeLessThan(ok.quality);
  });
  it('처리한 단계 수가 숙련도(레벨)로 쌓인다', () => {
    const s = principal(); const a = hire(s, 'INTERN', 'dev');
    addSubWork(s, { [a.id]: 13 });
    expect(a.xp).toBe(13); expect(subLevel(a)).toBe(2);
  });
  it('문서/PM형이 있으면 모든 업무 due +10% (중복 없음)', () => {
    const s = principal();
    expect(dueBonusFor(s)).toBe(1);
    hire(s, 'INTERN', 'doc'); hire(s, 'JUNIOR', 'doc');
    expect(dueBonusFor(s)).toBeCloseTo(1.1);
  });
});

describe('업무 분배형', () => {
  it('고용하면 TO를 쓰지 않고 선임급 도입비만 팀 예산에서 나가며, 한 명만 고용된다', () => {
    const s = lead(); s.teamBudget = 2_000_000;
    expect(dispatchEveryFor(s)).toBeNull();
    const to = toFor(s);
    hireDispatcher(s);
    expect(s.teamBudget).toBe(2_000_000 - SUB_TIER.SENIOR.fee);
    expect(s.subs.length).toBe(0); expect(toFor(s)).toBe(to);
    expect(dispatchEveryFor(s)).not.toBeNull();
    expect(dispatcherBlockedReason(s)).toBe('이미 고용했습니다');
    fireDispatcher(s); expect(dispatchEveryFor(s)).toBeNull();
  });
  it('지시함의 업무를 처리 가능한 빈 부하 책상에 자동으로 나눠 주고, 막힌 다음 단계도 옮긴다', () => {
    const s = lead();
    const dev: Station = { id: 'D1', kind: 'DESK', x: 14, y: 5, taskId: null, sub: subInfo(hire(s, 'SENIOR', 'dev')) };
    const tst: Station = { id: 'D2', kind: 'DESK', x: 16, y: 5, taskId: null, sub: subInfo(hire(s, 'SENIOR', 'test')) };
    const w = new TaskWorld([dev, tst], 540); w.autoTakeOver = false; w.dispatchEvery = 5;
    const doc = w.spawnById('doc', 600);  // 문서: 아무도 못 함
    const bug = w.spawnById('bugfix', 600); // CODE(개발형) > FLASH(둘 다 못 함)
    w.tick(540);
    expect(doc.state).toBe('SPAWNED');
    expect(bug.state).toBe('IN_PROGRESS'); expect(bug.stationId).toBe('D1');
    const lg = w.spawnById('logging', 600);
    w.tick(546);
    expect(lg.stationId).toBe('D2');
  });
});

describe('업무 위임', () => {
  const desk = (s: GameState, tier: Parameters<typeof hire>[1], type: Parameters<typeof hire>[2]): { w: TaskWorld; st: Station } => {
    const u = hire(s, tier, type);
    const st: Station = { id: 'DESK-1', kind: 'DESK', x: 14, y: 5, taskId: null, sub: subInfo(u) };
    const w = new TaskWorld([st, { id: 'pc1', kind: 'PC', x: 8, y: 2, taskId: null }, { id: 'b1', kind: 'BUILD', x: 16, y: 2, taskId: null }], 540);
    w.autoTakeOver = false;
    return { w, st };
  };
  it('개발형 부하는 코딩 단계를 맡아 시간이 지나면 끝낸다', () => {
    const s = lead(); const { w, st } = desk(s, 'SENIOR', 'dev');
    const t = w.spawnById('feature', 180);
    w.pressInbox();
    expect(w.pressStation(st).code).toBe('DELEGATED');
    expect(w.carried).toBeNull();
    expect(t.state).toBe('IN_PROGRESS');
    w.tick(540 + 10);
    expect(t.state).toBe('IN_PROGRESS');
    w.tick(540 + 41);
    expect(t.state).toBe('IN_PROGRESS'); // 다음 단계(커밋)도 같은 부하가 회수 없이 이어서 처리
    expect(t.stepIndex).toBe(1);
    w.tick(540 + 41 + 6);
    expect(t.state).toBe('COMPLETED');
    expect(w.stats.completed).toBe(1); expect(w.stats.delegated).toBe(1);
    expect(w.subWork[st.sub!.subId]).toBe(2);
  });
  it('맡을 수 없는 단계는 거절한다', () => {
    const s = lead(); const { w, st } = desk(s, 'SENIOR', 'test');
    w.spawnById('feature', 180); w.pressInbox();
    expect(w.pressStation(st).code).toBe('SUB_CANT');
    expect(w.carried).not.toBeNull();
  });
  it('AI는 모든 단계를 처리하고 사람보다 빠르다', () => {
    const ai = desk(lead(), 'AI', 'ai');
    const human = desk(lead(), 'SENIOR', 'dev');
    for (const k of ['CODE', 'FLASH', 'VEHICLE_TEST', 'DOC', 'EDU'] as const) expect(ai.st.sub!.handles(k)).toBe(true);
    expect(human.st.sub!.handles('FLASH')).toBe(false);
    for (const x of [ai, human]) { x.w.spawnById('feature', 180); x.w.pressInbox(); x.w.pressStation(x.st); }
    expect(ai.w.stepDef(ai.w.tasks[0]).amount).toBeLessThan(human.w.stepDef(human.w.tasks[0]).amount);
  });
  it('위임에도 리소스가 든다', () => {
    const s = principal(); const { w, st } = desk(s, 'AI', 'ai');
    w.resources = { board: 0, gpu: 9, coffee: 0 };
    const t = w.spawnById('bugfix', 180); w.pressInbox();
    // CODE는 PC에서 → 부하(AI)에게 맡기고 끝난 뒤 FLASH(보드 필요)를 다시 맡기면 보드 부족
    w.pressStation(st); w.tick(540 + 60); w.pressStation(st);
    expect(t.stepIndex).toBe(1);
    expect(w.pressStation(st).code).toBe('NO_RESOURCE');
  });
  it('부하의 품질 배율이 업무 품질에 반영된다', () => {
    const s = principal(); const { w, st } = desk(s, 'INTERN', 'dev');
    const t = w.spawnById('feature', 180); w.pressInbox(); w.pressStation(st); w.tick(540 + 100);
    expect(t.quality).toBeCloseTo(SUB_TIER.INTERN.quality);
  });
  it('빌드 단계: 인프라형이 맡으면 회수가 늦어도 품질이 떨어지지 않는다', () => {
    const s = lead(); const { w, st } = desk(s, 'SENIOR', 'infra');
    const t = w.spawnById('bugfix', 180);
    t.stepIndex = 1; t.state = 'CARRIED'; w.carried = t;
    w.pressStation(st); w.tick(540 + 31);
    expect(t.state).toBe('STEP_DONE');
    const q = t.quality;
    w.tick(540 + 300); // 회수 유예(30분)를 훌쩍 넘긴 뒤
    w.pressStation(st);
    expect(t.quality).toBe(q);
  });
  it('부하 책상의 업무도 due가 지나면 상사가 처리한다', () => {
    const s = principal(); const { w, st } = desk(s, 'INTERN', 'dev');
    const t = w.spawnById('feature', 30); w.pressInbox(); w.pressStation(st);
    w.tick(540 + 45);
    expect(t.escalated).toBe(true);
    w.finishDay();
    expect(t.state).toBe('TAKEN_OVER');
    expect(st.taskId).toBeNull();
  });
  it('settleDay가 부하 숙련도와 위임 건수를 반영한다', () => {
    const s = principal(); const { w, st } = desk(s, 'INTERN', 'dev');
    w.spawnById('feature', 180); w.pressInbox(); w.pressStation(st); w.tick(540 + 80); w.pressStation(st); w.pressStation(st); w.tick(540 + 200);
    const r = evaluateDay({ day: 1, rank: s.rank, world: w, reputation: 50, streakDays: 0 });
    const out = settleDay(s, r, w);
    expect(out.delegated).toBe(1);
    expect(s.subs[0].xp).toBe(2);
  });
});

describe('코스튬', () => {
  it('돈이 모자라거나 직급이 낮으면 살 수 없다', () => {
    const s = newGameState();
    const hoodie = ITEMS.find((i) => i.id === 'top_hoodie')!;
    expect(buyBlockedReason(s, hoodie)).toMatch(/살 수 없/);
    const shirt = ITEMS.find((i) => i.id === 'top_check')!;
    s.money = 10;
    expect(buyBlockedReason(s, shirt)).toMatch(/돈/);
    s.money = 1_000_000;
    buyItem(s, 'top_check');
    expect(s.money).toBe(1_000_000 - shirt.price);
    expect(buyBlockedReason(s, shirt)).toMatch(/이미/);
  });
  it('같은 칸은 하나만 입고, 입으면 효과가 적용된다', () => {
    const s = newGameState(); s.money = 5_000_000;
    buyItem(s, 'top_check'); equipItem(s, 'top_check');
    expect(equipEffects(s).codeSpeed).toBeCloseTo(0.05);
    expect(toggleEquip(s, 'top_check')).toBe(false);
    expect(equipEffects(s).codeSpeed).toBe(0);
  });
  it('세트는 상의와 하의 칸을 함께 차지하고, 다른 옷을 입으면 세트가 통째로 벗겨진다', () => {
    const s = newGameState(); s.rank = 'LAB_HEAD'; s.money = 9_000_000;
    buyItem(s, 'set_suit'); buyItem(s, 'bottom_jogger');
    equipItem(s, 'set_suit');
    expect(s.equipped.top).toBe('set_suit'); expect(s.equipped.bottom).toBe('set_suit');
    expect(equipEffects(s).promoScore).toBeCloseTo(0.05);
    equipItem(s, 'bottom_jogger');
    expect(isEquipped(s, 'set_suit')).toBe(false);
    expect(s.equipped.top).toBeUndefined();
    expect(s.equipped.bottom).toBe('bottom_jogger');
  });
  it('미리 입어보기는 잠긴 세트와 개별 파츠를 조합해도 실제 구매·착용 상태를 바꾸지 않는다', () => {
    const s = newGameState();
    buyItem(s, 'top_check');
    equipItem(s, 'top_check');
    const balance = s.money;
    const suit = ITEMS.find((it) => it.id === 'set_suit')!;
    const shoes = ITEMS.find((it) => it.id === 'shoes_loafers')!;
    const pants = ITEMS.find((it) => it.id === 'bottom_pleats')!;

    expect(buyBlockedReason(s, suit)).not.toBeNull();
    const withSuit = tryOnItem(tryOnItem(s.equipped, shoes), suit);
    expect(withSuit).toEqual({ top: suit.id, bottom: suit.id, shoes: shoes.id });
    expect(tryOnItem(withSuit, pants)).toEqual({ bottom: pants.id, shoes: shoes.id });
    expect(withSuit.top).toBe(suit.id);
    expect(s.equipped).toEqual({ top: 'top_check' });
    expect(s.owned).toEqual(['top_check']);
    expect(s.money).toBe(balance);
    expect(equipEffects(s).promoScore).toBe(0);
  });
  it('같은 종류 비율 효과는 합계 +15%까지만 적용된다', () => {
    const s = newGameState(); s.rank = 'LAB_HEAD'; s.money = 99_000_000;
    for (const id of ['top_hoodie', 'bottom_jogger', 'shoes_runner']) { buyItem(s, id); equipItem(s, id); }
    expect(equipEffects(s).moveSpeed).toBeCloseTo(0.08); // 이동 속도: 조거 3 + 러닝화 5
    // 캡 검증: 합이 상한을 넘도록 직접 효과를 쌓아도 EFFECT_CAP에서 멈춘다
    s.equipped = { top: 'set_suit', bottom: 'set_suit', acc: 'acc_watch' };
    expect(equipEffects(s).reportScore).toBeLessThanOrEqual(EFFECT_CAP);
    expect(equipEffects(s).timeGrace).toBe(5);
  });
  it('후드집업: 코딩 작업량이 줄고 스트레스 증가가 줄어든다', () => {
    const s = principal(); s.money = 5_000_000;
    buyItem(s, 'top_hoodie'); equipItem(s, 'top_hoodie');
    expect(amountMulFor(s)('CODE')).toBeCloseTo(0.92);
    expect(amountMulFor(s)('FLASH')).toBe(1);
    s.stress = 0;
    const w = new TaskWorld([], 540);
    const t = w.spawnById('doc', 180); t.state = 'TAKEN_OVER';
    const r = evaluateDay({ day: 1, rank: s.rank, world: w, reputation: 50, streakDays: 0 });
    settleDay(s, r, { tasks: Array.from({ length: 5 }, () => t), resources: w.resources, vitals: { stamina: 100 } });
    expect(s.stress).toBe(Math.round(5 * 4 * 0.95));
  });
  it('슬랙스: 지각 기준이 5분 늘어난다', () => {
    const s = senior(); s.money = 1_000_000;
    const base = lateMinute(s);
    buyItem(s, 'bottom_slacks'); equipItem(s, 'bottom_slacks');
    expect(lateMinute(s)).toBe(base + 5);
    const q = buildQuiz('WEEKLY', new RNG(), 0, 3);
    while (!quizDone(q)) answerQuiz(q, 0);
    const out = applyWeeklyResult(s, q, base + 3);
    expect(out.lines.join()).not.toMatch(/지각/);
  });
  it('투블럭: 회의 성공 판정에 +3%가 더해진다', () => {
    const s = newGameState(); s.money = 100_000;
    buyItem(s, 'hair_twoblock'); equipItem(s, 'hair_twoblock');
    expect(equipEffects(s).meetingPass).toBeCloseTo(0.03);
  });
});
