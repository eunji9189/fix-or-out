import { describe, expect, it } from 'vitest';
import { HISTORY_KEEP, OUT_DAYS, PROMOTION, WARN_DAYS, yearOf, type Grade } from '../config/balance';
import { doorEvent } from '../config/growth';
import { advanceDay, applyDayResult, newGameState, type GameState } from '../core/GameState';
import { TaskWorld } from '../systems/TaskStateMachine';
import { RNG } from '../core/RNG';
import type { DailyResult } from '../systems/EvaluationSystem';
import { DRIVE_BONUS_RATIO, DriveGame, answerQuiz, applyClientResult, applyExecResult, buildQuiz, quizDone } from '../systems/EventSystem';
import { closeDayEvents, kpiMonths, promotionStatus } from '../systems/ProgressionSystem';
import {
  addRecord, compareRecords, daysToOut, deserialize, hasSave, isOut, isWarned, loadGame, loadHall, recordOf, saveGame, serialize, clearSave, type KV,
} from '../systems/SaveSystem';

const mem = (): KV & { data: Record<string, string> } => {
  const data: Record<string, string> = {};
  return { data, getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = v; }, removeItem: (k) => { delete data[k]; } };
};
const res = (grade: Grade, rank: GameState['rank'] = 'RESEARCHER', repAfter = 50): DailyResult => ({ day: 1, rank, grade, repAfter, streakAfter: 0, repDelta: 0, trustDelta: 0 } as unknown as DailyResult);
const perfect = (q: ReturnType<typeof buildQuiz>, pick: number): void => { while (!quizDone(q)) answerQuiz(q, pick); };
const quizOf = (id: 'CLIENT' | 'EXEC', best: boolean) => {
  const q = buildQuiz(id, new RNG(), 0, 3);
  while (!quizDone(q)) { const i = q.questions[q.answers.length].choices.findIndex((c) => c.points === (best ? 2 : 0)); answerQuiz(q, i); }
  return q;
};

describe('세이브', () => {
  it('저장 후 불러오면 같은 상태가 복원된다', () => {
    const st = mem(); const s = newGameState();
    s.day = 42; s.rank = 'PRINCIPAL'; s.money = 12345; s.owned = ['top_check']; s.equipped = { top: 'top_check' };
    saveGame(s, st);
    expect(hasSave(st)).toBe(true);
    expect(loadGame(st)).toEqual(s);
  });
  it('세이브가 없거나 깨졌거나 버전이 다르면 null', () => {
    const st = mem();
    expect(loadGame(st)).toBeNull();
    st.setItem('fixout.save', '{깨짐');
    expect(loadGame(st)).toBeNull();
    expect(deserialize(JSON.stringify({ v: 99, state: newGameState() }))).toBeNull();
    expect(deserialize(JSON.stringify({ v: 1, state: { day: 3, rank: 'CEO' } }))).toBeNull();
  });
  it('빠진 필드는 새 게임 기본값으로 채워진다', () => {
    const s = deserialize(JSON.stringify({ v: 1, state: { day: 5, rank: 'SENIOR' } }))!;
    expect(s.day).toBe(5); expect(s.subs).toEqual([]); expect(s.today.meeting).toBe('none');
  });
  it('세이브 지우기', () => {
    const st = mem(); saveGame(newGameState(), st); clearSave(st);
    expect(hasSave(st)).toBe(false);
    expect(serialize(newGameState())).toContain('"v":1');
  });
  it('일일 기록은 최근 HISTORY_KEEP개만 남는다', () => {
    const s = newGameState();
    for (let i = 0; i < HISTORY_KEEP + 20; i++) s.history.push(res('B'));
    advanceDay(s);
    expect(s.history).toHaveLength(HISTORY_KEEP);
  });
});

describe('권고사직과 명예의 전당', () => {
  it('평판 10 미만이 연속되면 5일째 경고, 15일째 Out', () => {
    const s = newGameState();
    for (let i = 1; i < WARN_DAYS; i++) applyDayResult(s, res('D', 'RESEARCHER', 5), s.resources);
    expect(isWarned(s)).toBe(false);
    applyDayResult(s, res('D', 'RESEARCHER', 5), s.resources);
    expect(isWarned(s)).toBe(true); expect(daysToOut(s)).toBe(OUT_DAYS - WARN_DAYS); expect(isOut(s)).toBe(false);
    for (let i = WARN_DAYS; i < OUT_DAYS; i++) applyDayResult(s, res('D', 'RESEARCHER', 5), s.resources);
    expect(isOut(s)).toBe(true);
  });
  it('평판이 10 이상으로 회복되면 연속 카운트가 초기화된다', () => {
    const s = newGameState();
    for (let i = 0; i < 7; i++) applyDayResult(s, res('D', 'RESEARCHER', 5), s.resources);
    applyDayResult(s, res('B', 'RESEARCHER', 12), s.resources);
    expect(s.lowRepDays).toBe(0); expect(isWarned(s)).toBe(false);
  });
  it('S등급 횟수와 최고 평판이 기록된다', () => {
    const s = newGameState();
    applyDayResult(s, res('S', 'RESEARCHER', 80), s.resources);
    applyDayResult(s, res('B', 'RESEARCHER', 60), s.resources);
    expect(s.sCount).toBe(1); expect(s.maxRep).toBe(80);
  });
  it('명예의 전당: 엔딩 > 직급 > 근속 순으로 최대 10개', () => {
    const st = mem();
    const mk = (rank: GameState['rank'], day: number): GameState => ({ ...newGameState(), rank, day });
    addRecord(recordOf(mk('PRINCIPAL', 200), false), st);
    addRecord(recordOf(mk('DIVISION_HEAD', 900), true), st);
    addRecord(recordOf(mk('PRINCIPAL', 300), false), st);
    addRecord(recordOf(mk('SENIOR', 999), false), st);
    const list = loadHall(st);
    expect(list.map((r) => [r.rank, r.day])).toEqual([['DIVISION_HEAD', 900], ['PRINCIPAL', 300], ['PRINCIPAL', 200], ['SENIOR', 999]]);
    for (let i = 0; i < 15; i++) addRecord(recordOf(mk('SENIOR', i), false), st);
    expect(loadHall(st)).toHaveLength(10);
    expect(compareRecords(recordOf(mk('SENIOR', 1), true), recordOf(mk('DIVISION_HEAD', 1), false))).toBeLessThan(0);
  });
});

describe('회의실 이벤트 확장', () => {
  it('문 이벤트는 하루 최대 1개이고 직급에 따라 열린다', () => {
    expect(doorEvent(3, 0)).toBe('WEEKLY');
    expect(doorEvent(1, 1)).toBeNull(); expect(doorEvent(1, 2)).toBe('CLIENT');
    expect(doorEvent(5, 4)).toBeNull(); expect(doorEvent(5, 5)).toBe('EXEC');
    for (let d = 1; d <= 30; d++) expect([null, 'WEEKLY', 'CLIENT', 'EXEC']).toContain(doorEvent(d, 7));
  });
  it('고객사 회의 성공: 평판 +4, 고과 +20, 성공 횟수 증가 / 실패: 평판 -2', () => {
    const s = newGameState(); s.rank = 'PRINCIPAL'; s.reputation = 50;
    const ok = applyClientResult(s, quizOf('CLIENT', true), 600);
    expect(ok.success).toBe(true); expect(s.reputation).toBe(54); expect(s.today.bonus).toBe(20); expect(s.clientSuccess).toBe(1);
    const f = newGameState(); f.reputation = 50;
    expect(applyClientResult(f, quizOf('CLIENT', false), 600).success).toBe(false);
    expect(f.reputation).toBe(48); expect(f.clientSuccess).toBe(0);
  });
  it('경영진 회의 성공: 팀 예산 증가와 성공 횟수, 지각이면 보상 절반 + 신뢰 하락', () => {
    const s = newGameState(); s.rank = 'DIRECTOR'; s.teamBudget = 0;
    applyExecResult(s, quizOf('EXEC', true), 600);
    expect(s.teamBudget).toBe(250_000 * 2); expect(s.execSuccess).toBe(1);
    const l = newGameState(); l.rank = 'DIRECTOR'; l.teamBudget = 0; l.bossTrust = 50;
    applyExecResult(l, quizOf('EXEC', true), 700);
    expect(l.teamBudget).toBe(250_000); expect(l.bossTrust).toBe(47); expect(l.today.meeting).toBe('late');
  });
  it('일정에 있던 고객사/경영진 회의에 안 가면 퇴근 때 불참 처리', () => {
    const s = newGameState(); s.rank = 'PRINCIPAL'; s.day = 6; // 6일째 = day%5==1 고객사 회의
    expect(closeDayEvents(s).missedMeeting).toBe(true);
    s.today.meeting = 'ontime';
    expect(closeDayEvents(s).missedMeeting).toBe(false);
  });
  it('질문 풀은 한 번에 묻는 개수보다 충분히 많다', () => {
    const q = buildQuiz('CLIENT', new RNG(), 0, 3); perfect(q, 0);
    expect(q.questions).toHaveLength(3);
  });
});

describe('팀장 이후 진급 조건', () => {
  const hist = (grades: Grade[]): DailyResult[] => grades.map((g) => res(g));
  it('KPI: 최근 N개월 월평균 등급이 모두 A 이상이어야 한다', () => {
    expect(kpiMonths(hist(Array(10).fill('A')), 2)).toBe(true);
    expect(kpiMonths(hist(Array(9).fill('A')), 2)).toBe(false); // 기록 부족
    expect(kpiMonths(hist([...Array(5).fill('B'), ...Array(5).fill('S')]), 2)).toBe(false);
    expect(kpiMonths(hist([...Array(5).fill('S'), ...Array(5).fill('A')]), 2)).toBe(true);
  });
  it('팀장 > 실장은 KPI, 실장 > 연구소장은 경영진 회의 3회, 연구소장 > 본부장은 고객사 회의 5회', () => {
    const s = newGameState(); s.rank = 'TEAM_LEAD'; s.streakDays = 7; s.day = 400; s.subs = [];
    expect(promotionStatus(s).ready).toBe(false);
    s.history = hist(Array(10).fill('A'));
    expect(promotionStatus(s).ready).toBe(true);
    s.rank = 'DIRECTOR'; s.streakDays = 8; s.day = 500;
    expect(promotionStatus(s).ready).toBe(false);
    s.execSuccess = 3; expect(promotionStatus(s).ready).toBe(true);
    s.rank = 'LAB_HEAD'; s.streakDays = 10; s.day = 700;
    expect(promotionStatus(s).ready).toBe(false);
    s.clientSuccess = 5; expect(promotionStatus(s).ready).toBe(true);
    expect(PROMOTION.LAB_HEAD?.blocked).toBeUndefined();
  });
});

describe('차량 시연 주행 (고객사 회의 차고지 버전)', () => {
  const run = (g: DriveGame): void => { for (let i = 0; i < 400 && !g.done; i++) g.update(50); };
  it('장애물이 모두 지나가면 끝나고, 피한 수 + 충돌 수 = 전체', () => {
    const g = new DriveGame(new RNG(3)); run(g);
    expect(g.done).toBe(true); expect(g.passed + g.hits).toBe(g.total); expect(g.spawned).toBe(g.total);
  });
  it('차선을 바꾸지 않으면 같은 차선 장애물에 부딪힌다', () => {
    const g = new DriveGame(new RNG(5)); g.lane = 0; run(g);
    expect(g.hits).toBeGreaterThan(0);
  });
  it('차선은 0~2 안에서만 움직인다', () => {
    const g = new DriveGame(new RNG(1));
    g.move(-1); g.move(-1); expect(g.lane).toBe(0);
    g.move(1); g.move(1); g.move(1); expect(g.lane).toBe(2);
  });
  it('항상 장애물이 없는 차선으로 옮기면 전부 피한다', () => {
    const g = new DriveGame(new RNG(9));
    for (let i = 0; i < 400 && !g.done; i++) {
      const next = g.obstacles.filter((o) => !o.resolved).sort((a, b) => b.y - a.y)[0];
      if (next && next.lane === g.lane) g.move(g.lane === 0 ? 1 : -1);
      g.update(50);
    }
    expect(g.ratio).toBeGreaterThanOrEqual(DRIVE_BONUS_RATIO);
  });
});

describe('주행 목표 (회피/충돌 랜덤)', () => {
  it('장애물은 5개이고, 목표는 회피 + 충돌 = 5 (충돌 1~3)', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const g = new DriveGame(new RNG(seed));
      expect(g.total).toBe(5); expect(g.goalAvoid + g.goalHits).toBe(5);
      expect(g.goalHits).toBeGreaterThanOrEqual(1); expect(g.goalHits).toBeLessThanOrEqual(3);
    }
  });
  it('목표와 정확히 같으면 score 1, 한 개 벗어나면 0.8', () => {
    const g = new DriveGame(new RNG(2));
    g.passed = g.goalAvoid; g.hits = g.goalHits; expect(g.goalMet).toBe(true); expect(g.score).toBe(1);
    g.passed -= 1; g.hits += 1; expect(g.goalMet).toBe(false); expect(g.score).toBeCloseTo(0.8);
  });
});

describe('캐릭터와 코딩 입력', () => {
  it('새 게임 기본값과 세이브 복원에 성별과 이름이 들어간다', () => {
    const s = newGameState(); s.gender = 'F'; s.playerName = '송은지';
    const back = deserialize(serialize(s))!;
    expect(back.gender).toBe('F'); expect(back.playerName).toBe('송은지');
    expect(deserialize(JSON.stringify({ v: 1, state: { day: 2, rank: 'SENIOR' } }))!.gender).toBe('M');
  });
  it('연차는 7일마다 바뀐다', () => { expect(yearOf(7)).toBe(1); expect(yearOf(8)).toBe(2); });
  it('개발용 일괄 완료: 남은 업무가 모두 완료 처리된다', () => {
    const w = new TaskWorld([{ id: 'pc1', kind: 'PC', x: 1, y: 1, taskId: null }], 540);
    w.spawnById('feature', 180); w.spawnById('bugfix', 180); w.pressInbox();
    expect(w.devCompleteAll()).toBe(2);
    expect(w.active).toHaveLength(0); expect(w.stats.completed).toBe(2); expect(w.carried).toBeNull();
  });
});
