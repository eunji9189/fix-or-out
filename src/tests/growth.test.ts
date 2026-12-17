import { describe, expect, it } from 'vitest';
import { PROMOTION, STATION_COUNTS, yearOf, type Rank } from '../config/balance';
import { OFFICE_MAP, GARAGE_TOP } from '../config/maps/office';
import { INTEL_MAX_LEVEL, meetingDay } from '../config/growth';
import { advanceDay, newGameState } from '../core/GameState';
import { RNG } from '../core/RNG';
import type { Station } from '../model/Task';
import { applyActivity, blockedReason, slotsFor, studyTargets } from '../systems/ActivitySystem';
import { carryCapFor, intelLevel } from '../systems/ProgressionSystem';
import { evaluateDay } from '../systems/EvaluationSystem';
import {
  RhythmGame, answerQuiz, applyReportResult, applyWeeklyResult, buildQuiz, quizPoints, quizRatio,
} from '../systems/EventSystem';
import { applyUnlocks, interactTarget, isSolid, parseMap } from '../systems/Grid';
import {
  closeDayEvents, monthlyPay, performanceScore, promotionScore, promotionStatus, resolvePromotion, settleDay, skillAmountMul,
  skillLevel, skillXpFromTasks,
} from '../systems/ProgressionSystem';
import { TaskSpawner } from '../systems/TaskSpawner';
import { TaskWorld } from '../systems/TaskStateMachine';
import { RANK_BALANCE } from '../config/balance';

const stations = (): Station[] => [
  { id: 'pc1', kind: 'PC', x: 8, y: 2, taskId: null },
  { id: 'b1', kind: 'BUILD', x: 16, y: 2, taskId: null },
  { id: 'v1', kind: 'VEHICLE', x: 20, y: 9, taskId: null },
];
const mkWorld = (): TaskWorld => { const w = new TaskWorld(stations(), 540); w.autoTakeOver = false; return w; };

describe('맵: 차고지와 직급별 시설', () => {
  const map = parseMap(OFFICE_MAP);
  it('차고지는 같은 맵 아래쪽의 걸을 수 있는 바닥이다', () => {
    expect(map.tiles[GARAGE_TOP][5]).toBe('garage');
    expect(isSolid(map, 5, GARAGE_TOP)).toBe(false);
    expect(interactTarget(map, { x: 5, y: GARAGE_TOP + 1 }, 'up')).toBeNull(); // 바닥은 상호작용 대상이 아니다
    expect(map.tiles.flat().filter((t) => t === 'car').length).toBe(3);
  });
  it('직급에 맞는 개수만 시설을 쓰고 나머지는 통과/사용 불가인 잠긴 자리가 된다', () => {
    const count = (m: typeof map, t: string): number => m.tiles.flat().filter((x) => x === t).length;
    const r = applyUnlocks(map, STATION_COUNTS.RESEARCHER);
    expect([count(r, 'pc'), count(r, 'build'), count(r, 'car')]).toEqual([3, 1, 2]);
    expect(count(r, 'locked')).toBe(3 + 2 + 1);
    const lockedPos = r.tiles.flatMap((row, y) => row.map((t, x) => ({ t, x, y }))).find((c) => c.t === 'locked')!;
    expect(isSolid(r, lockedPos.x, lockedPos.y)).toBe(true);
    expect(interactTarget(r, { x: lockedPos.x, y: lockedPos.y + 1 }, 'up')).toBeNull();
    const p = applyUnlocks(map, STATION_COUNTS.PRINCIPAL);
    expect([count(p, 'pc'), count(p, 'build'), count(p, 'car')]).toEqual([5, 2, 3]);
  });
});

describe('스킬', () => {
  it('XP 문턱에 따라 레벨이 오르고 최대 5레벨', () => {
    expect([0, 9, 10, 30, 150, 9999].map(skillLevel)).toEqual([0, 0, 1, 2, 5, 5]);
  });
  it('레벨이 높을수록 해당 단계 작업량이 줄고, 교육은 영향이 없다', () => {
    const mul = skillAmountMul({ coding: 30, doc: 0, hwTest: 150, comm: 0 });
    expect(mul('CODE')).toBeCloseTo(0.92); // Lv2
    expect(mul('DOC')).toBe(1);
    expect(mul('FLASH')).toBeCloseTo(0.8); // Lv5
    expect(mul('EDU')).toBe(1);
    const w = mkWorld(); w.amountMul = mul;
    const t = w.spawnById('feature', 1000);
    expect(w.stepDef(t).amount).toBeCloseTo(4 * 0.92);
  });
  it('완료한 업무의 가치에 비례해 업무가 쓰는 스킬에 XP가 쌓인다', () => {
    const w = mkWorld();
    const a = w.spawnById('feature', 1000); a.state = 'COMPLETED'; // CODE, COMMIT -> coding 하나, 가치 20 -> 4xp
    const b = w.spawnById('bugfix', 1000); b.state = 'COMPLETED'; // coding + hwTest, 가치 35 -> 7xp를 2개로
    const c = w.spawnById('doc', 1000); // 미완료는 제외
    expect(c.state).toBe('SPAWNED');
    expect(skillXpFromTasks(w.tasks)).toEqual({ coding: 4 + 4, hwTest: 4 });
  });
});

describe('체력', () => {
  it('연타/홀드로 체력이 줄고, 0이 되면 작업 속도가 절반이 된다', () => {
    const w = mkWorld(); w.vitals = { stamina: 1, max: 100 };
    const t = w.spawnById('feature', 5000); w.pressInbox();
    const pc = w.stations[0];
    w.pressStation(pc); w.pressStation(pc); // 배치, 작업 시작
    w.typeKey(pc, t.typeKey!);
    expect(t.progress).toBe(1); expect(w.vitals.stamina).toBeCloseTo(0.4);
    w.typeKey(pc, t.typeKey!);
    expect(t.progress).toBe(2); expect(w.vitals.stamina).toBe(0);
    w.typeKey(pc, t.typeKey!);
    expect(t.progress).toBe(2.5); // 체력 0: 절반 효율
  });
});

describe('직급별 업무 해금', () => {
  it('연구원은 학습/릴리즈/긴급수정이 나오지 않고, 선임은 학습/릴리즈가, 책임은 긴급수정까지 나온다', () => {
    const seen = (rank: Rank): Set<string> => {
      const ids = new Set<string>();
      const w = mkWorld(); const sp = new TaskSpawner(new RNG(7), { ...RANK_BALANCE[rank], maxConcurrent: 99, spawnInterval: 1 }, 540, rank);
      for (let i = 0; i < 400; i++) {
        w.tick(540 + i);
        for (const t of sp.update(w, 5)) { ids.add(t.typeId); t.state = 'COMPLETED'; }
      }
      return ids;
    };
    const r = seen('RESEARCHER'); const s = seen('SENIOR'); const p = seen('PRINCIPAL');
    expect(['train', 'release', 'hotfix'].some((x) => r.has(x))).toBe(false);
    expect(s.has('train') && s.has('release')).toBe(true); expect(s.has('hotfix')).toBe(false);
    expect(p.has('hotfix')).toBe(true);
  });
});

describe('진급', () => {
  it('연구원 > 선임: 평판 연속일 + 교육 2개 이수가 모두 필요하다', () => {
    const s = newGameState();
    s.streakDays = 3;
    let st = promotionStatus(s);
    expect(st.next).toBe('SENIOR'); expect(st.ready).toBe(false);
    expect(st.checks.find((c) => c.label.includes('교육'))!.ok).toBe(false);
    s.eduDone = 2; st = promotionStatus(s);
    expect(st.ready).toBe(true);
  });
  it('재도전 대기 중에는 조건을 채워도 심사를 받을 수 없고, 하루가 지나면 대기가 줄어든다', () => {
    const s = newGameState(); s.streakDays = 3; s.eduDone = 2; s.promotionCooldown = 2;
    expect(promotionStatus(s).ready).toBe(false);
    advanceDay(s); advanceDay(s);
    expect(s.promotionCooldown).toBe(0); expect(promotionStatus(s).ready).toBe(true);
  });
  it('선임 > 책임은 상사 보고 2회 성공, 책임 > 파트장은 부하 1명이 필요하고, 팀장 이후는 아직 막혀 있다', () => {
    const s = newGameState(); s.rank = 'SENIOR'; s.streakDays = 4;
    expect(promotionStatus(s).ready).toBe(false);
    s.reportSuccess = 2; expect(promotionStatus(s).ready).toBe(true);
    s.rank = 'PRINCIPAL'; s.streakDays = 5; s.day = 130; s.subs = Array.from({ length: 5 }, (_, i) => ({ id: i + 1, name: 'x', type: 'dev' as const, tier: 'INTERN' as const, xp: 0, morale: 70, praisedToday: false }));
    expect(promotionStatus(s).ready).toBe(true); // 부하 1명 이상이면 충족
    s.subs = [];
    expect(promotionStatus(s).ready).toBe(false);
    s.rank = 'TEAM_LEAD'; s.streakDays = 7; s.day = 400;
    expect(promotionStatus(s).ready).toBe(false); // 팀 KPI 등 추후 이벤트 필요
  });
  it('연차: 7일마다 1년차씩', () => { expect([1, 7, 8, 15].map(yearOf)).toEqual([1, 1, 2, 3]); });
  it('심사 점수 = 실적 40% + 발표 30% + 질의 30%, 합격선 이상이면 진급하고 연속일이 초기화된다', () => {
    expect(promotionScore(100, 50, 0)).toBe(55);
    const s = newGameState(); s.streakDays = 3;
    const fail = resolvePromotion(s, PROMOTION.RESEARCHER!.cutoff - 1);
    expect(fail.passed).toBe(false); expect(s.rank).toBe('RESEARCHER'); expect(s.promotionCooldown).toBe(2); expect(s.streakDays).toBe(3);
    s.promotionCooldown = 0;
    const ok = resolvePromotion(s, 60);
    expect(ok.passed).toBe(true); expect(s.rank).toBe('SENIOR'); expect(s.streakDays).toBe(0);
  });
  it('실적 점수는 최근 5일 등급 평균', () => {
    const w = mkWorld();
    const mk = (score: number) => { const t = w.spawnById('feature', 1000); t.state = 'COMPLETED'; t.score = score; return evaluateDay({ day: 1, rank: 'RESEARCHER', world: w, reputation: 50, streakDays: 0 }); };
    const hist = [mk(80), mk(80)]; // 모두 S (80/60 = 133%)... 같은 월드 누적이라 더 높다
    expect(performanceScore([])).toBe(0);
    expect(performanceScore(hist)).toBe(100);
  });
});

describe('이벤트', () => {
  const pickBest = (q: ReturnType<typeof buildQuiz>): void => {
    while (q.answers.length < q.questions.length) answerQuiz(q, q.questions[q.answers.length].choices.findIndex((c) => c.points === 2));
  };
  it('질문 수만큼 묻고, 보기 순서는 섞여도 점수는 보기에 붙어 있다', () => {
    const q = buildQuiz('REPORT', new RNG(3));
    expect(q.questions.length).toBe(3);
    q.questions.forEach((x) => expect(x.choices.map((c) => c.points).sort()).toEqual([0, 1, 2]));
    pickBest(q); expect(quizPoints(q)).toBe(6); expect(quizRatio(q)).toBe(1);
  });
  it('보너스는 최대 점수를 넘지 않는다', () => {
    const q = buildQuiz('WEEKLY', new RNG(1), 5); pickBest(q);
    expect(quizPoints(q)).toBe(6);
  });
  it('주간회의: 성공 평판 +2, 지각이면 +1과 신뢰 -3, 실패 -1', () => {
    const good = (): ReturnType<typeof buildQuiz> => { const q = buildQuiz('WEEKLY', new RNG(2)); pickBest(q); return q; };
    const s = newGameState();
    expect(applyWeeklyResult(s, good(), 10 * 60 + 30).success).toBe(true);
    expect(s.reputation).toBe(52); expect(s.today.meeting).toBe('ontime');
    const s2 = newGameState(); applyWeeklyResult(s2, good(), 11 * 60 + 30);
    expect(s2.reputation).toBe(51); expect(s2.bossTrust).toBe(47); expect(s2.today.meeting).toBe('late');
    const bad = buildQuiz('WEEKLY', new RNG(2));
    while (bad.answers.length < bad.questions.length) answerQuiz(bad, bad.questions[bad.answers.length].choices.findIndex((c) => c.points === 0));
    const s3 = newGameState(); expect(applyWeeklyResult(s3, bad, 600).success).toBe(false); expect(s3.reputation).toBe(49);
  });
  it('상사 보고: 성공이면 신뢰 +5, 고과 +15, 성공 횟수 +1 / 실패면 신뢰 -5', () => {
    const q = buildQuiz('REPORT', new RNG(5)); pickBest(q);
    const s = newGameState(); const r = applyReportResult(s, q);
    expect(r.success).toBe(true); expect(s.bossTrust).toBe(55); expect(s.today.bonus).toBe(15); expect(s.reportSuccess).toBe(1); expect(s.today.reportDone).toBe(true);
    const bad = buildQuiz('REPORT', new RNG(5));
    while (bad.answers.length < bad.questions.length) answerQuiz(bad, bad.questions[bad.answers.length].choices.findIndex((c) => c.points === 0));
    const s2 = newGameState(); expect(applyReportResult(s2, bad).success).toBe(false); expect(s2.bossTrust).toBe(45); expect(s2.reportSuccess).toBe(0);
  });
  it('회의 일정이 있는 날 불참하면 평판 -1, 신뢰 -3 (퇴근 직전 처리)', () => {
    const s = newGameState(); s.day = 3; expect(meetingDay(3)).toBe(true);
    expect(closeDayEvents(s).missedMeeting).toBe(true); expect(s.reputation).toBe(49); expect(s.bossTrust).toBe(47); expect(s.today.eventRep).toBe(-1);
    const s2 = newGameState(); s2.day = 3; s2.today.meeting = 'ontime'; expect(closeDayEvents(s2).missedMeeting).toBe(false);
    const s3 = newGameState(); s3.day = 4; expect(closeDayEvents(s3).missedMeeting).toBe(false);
  });
  it('발표 리듬: 맞게 누르면 적중, 틀리거나 늦으면 실패, 8번이면 끝', () => {
    const g = new RhythmGame(new RNG(9), 0);
    let now = 0;
    for (let i = 0; i < 4; i++) { now += 300; expect(g.press(g.arrow, now)).toBe('hit'); }
    expect(g.press(g.arrow === 'up' ? 'down' : 'up', now += 100)).toBe('miss');
    expect(g.tick(now + 100)).toBe(false); // 아직 시간 남음
    expect(g.tick(now + 5000)).toBe(true); // 시간 초과 = 실패
    now += 6000;
    while (!g.done) g.press(g.arrow, now += 100);
    expect(g.hits + g.misses).toBe(8); expect(g.hits).toBeGreaterThanOrEqual(4); expect(g.ratio).toBeLessThanOrEqual(1);
    expect(g.press('up', now)).toBeNull();
  });
});

describe('하루 정산과 월급', () => {
  it('이벤트 점수는 고과에 더해지고, 번아웃이면 기대 점수가 올라간다', () => {
    const w = mkWorld(); const a = w.spawnById('feature', 1000); a.state = 'COMPLETED'; a.score = 40;
    const base = evaluateDay({ day: 1, rank: 'RESEARCHER', world: w, reputation: 50, streakDays: 0 });
    const ev = evaluateDay({ day: 1, rank: 'RESEARCHER', world: w, reputation: 50, streakDays: 0, bonus: 15 });
    expect(ev.net).toBe(base.net + 15); expect(ev.bonus).toBe(15);
    const burn = evaluateDay({ day: 1, rank: 'RESEARCHER', world: w, reputation: 50, streakDays: 0, targetMul: 1.15 });
    expect(burn.target).toBe(Math.round(RANK_BALANCE.RESEARCHER.dailyTarget * 1.15)); expect(burn.burnout).toBe(true);
  });
  it('settleDay: 교육 이수 누적, 스킬 XP, 체력/스트레스 반영, 5일마다 월급', () => {
    const s = newGameState(); const w = mkWorld(); w.vitals = { stamina: 42, max: 100 };
    const e = w.spawnById('edu', 1000); e.state = 'COMPLETED'; e.score = 6;
    const doc = w.spawnById('doc', 10); w.tick(540 + 11); w.finishDay(); // 상사 처리 1건
    const r = evaluateDay({ day: 5, rank: 'RESEARCHER', world: w, reputation: s.reputation, streakDays: 0 });
    const money0 = s.money;
    const st = settleDay(s, r, w);
    expect(doc.state).toBe('TAKEN_OVER'); expect(s.eduDone).toBe(1); expect(st.eduDone).toBe(1);
    expect(s.stamina).toBe(42); expect(s.stress).toBe(4);
    expect(Object.values(s.skillXp).reduce((a, b) => a + b, 0)).toBeGreaterThan(0); // 교육 XP
    expect(st.salary).not.toBeNull(); expect(s.money).toBe(money0 + st.salary!.amount);
    expect(r.settle).toBe(st);
    const s2 = newGameState(); const r2 = { ...r, day: 4 };
    expect(settleDay(s2, r2, w).salary).toBeNull();
  });
  it('월급은 직급 월급에 최근 5일 등급 평균(+-20%)을 곱한다', () => {
    const mk = (grade: 'S' | 'D') => ({ grade }) as never;
    expect(monthlyPay('RESEARCHER', []).amount).toBe(3_000_000);
    expect(monthlyPay('RESEARCHER', [mk('S'), mk('S')]).amount).toBe(3_600_000);
    expect(monthlyPay('SENIOR', [mk('D')]).amount).toBe(3_200_000);
  });
});

describe('퇴근 후 활동', () => {
  it('슬롯은 2칸, 5일째마다 3칸', () => { expect([1, 4, 5, 10].map(slotsFor)).toEqual([2, 2, 3, 3]); });
  it('자기계발은 돈을 쓰고 고른 스킬 XP가 오른다. 돈이 부족하면 막힌다', () => {
    const s = newGameState();
    applyActivity(s, 'study', 'coding');
    expect(s.skillXp.coding).toBe(12); expect(s.money).toBe(270_000); expect(s.stress).toBe(5);
    s.money = 100; expect(blockedReason(s, 'study')).toBe('돈이 부족합니다'); expect(() => applyActivity(s, 'study', 'doc')).toThrow();
  });
  it('지능: 선임연구원부터 자기계발로 올리고, 레벨이 오를수록 들 수 있는 업무가 늘어 최대 3개', () => {
    const s = newGameState(); s.money = 1_000_000;
    expect(carryCapFor(s)).toBe(1); expect(studyTargets(s)).not.toContain('intel');
    expect(() => applyActivity(s, 'study', 'intel')).toThrow(); // 연구원은 못 올린다
    s.rank = 'SENIOR'; expect(studyTargets(s)).toContain('intel'); expect(carryCapFor(s)).toBe(1);
    applyActivity(s, 'study', 'intel'); expect(s.intelXp).toBe(12); expect(carryCapFor(s)).toBe(1);
    applyActivity(s, 'study', 'intel'); applyActivity(s, 'study', 'intel'); expect(s.intelXp).toBe(36); expect(carryCapFor(s)).toBe(2);
    for (let i = 0; i < 5; i++) applyActivity(s, 'study', 'intel');
    expect(intelLevel(s.intelXp)).toBe(INTEL_MAX_LEVEL); expect(carryCapFor(s)).toBe(3);
  });
  it('게임/운동/휴식/취미 효과', () => {
    const s = newGameState(); s.stress = 30; s.stamina = 50;
    applyActivity(s, 'game'); expect(s.stress).toBe(15); expect(s.stamina).toBe(60);
    applyActivity(s, 'exercise'); expect(s.maxStamina).toBe(101); expect(s.moveBuff).toBe(true);
    applyActivity(s, 'hobby'); expect(s.stress).toBe(5); expect(s.skillXp.comm).toBe(6);
    applyActivity(s, 'rest'); expect(s.stamina).toBe(101);
  });
  it('회식/야근은 아직 선택할 수 없다', () => {
    const s = newGameState();
    expect(blockedReason(s, 'party')).not.toBeNull(); expect(blockedReason(s, 'overtime')).not.toBeNull();
  });
  it('하룻밤 지나면 체력 회복(최대치까지), 스트레스 -5, 오늘 기록 초기화', () => {
    const s = newGameState(); s.stamina = 30; s.stress = 20; s.today.bonus = 15;
    advanceDay(s);
    expect(s.stamina).toBe(70); expect(s.stress).toBe(15); expect(s.today.bonus).toBe(0);
    s.stamina = 90; advanceDay(s); expect(s.stamina).toBe(100);
  });
});
