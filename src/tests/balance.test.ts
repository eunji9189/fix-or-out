import { describe, expect, it } from 'vitest';
import { RANK_BALANCE, RANKS, spawnPace, takenPenalty, targetPaceMul, type Grade } from '../config/balance';
import { PLAYERS, simulateDay } from './balanceSim';

const RUNS = 40;
const dist = (rank: (typeof RANKS)[number], day: number, p: keyof typeof PLAYERS, interfere = 0): Record<Grade, number> => {
  const g: Record<Grade, number> = { S: 0, A: 0, B: 0, C: 0, D: 0 };
  for (let i = 0; i < RUNS; i++) g[simulateDay(rank, day, PLAYERS[p], 2000 + i, interfere).result.grade]++;
  return g;
};

describe('밸런스: 업무 유입 속도', () => {
  it('직급이 오를수록 업무 생성 간격이 짧아지고(빨라지고) 동시 업무는 늘어난다', () => {
    for (let i = 1; i < RANKS.length; i++) {
      const a = RANK_BALANCE[RANKS[i - 1]], b = RANK_BALANCE[RANKS[i]];
      expect(b.spawnInterval).toBeLessThan(a.spawnInterval);
      expect(b.maxConcurrent).toBeGreaterThanOrEqual(a.maxConcurrent);
      expect(b.dailyTarget).toBeGreaterThan(a.dailyTarget);
    }
  });
  it('연차가 쌓일수록 같은 직급에서도 조금씩 빨라지고, 기대 점수도 함께 오른다', () => {
    expect(spawnPace(1)).toBe(1);
    expect(spawnPace(8)).toBeLessThan(spawnPace(1));
    expect(spawnPace(500)).toBeCloseTo(0.85);
    expect(targetPaceMul(8)).toBeGreaterThan(targetPaceMul(1));
  });
  it('시뮬레이션: 하루 평균 유입 업무 수가 직급이 오를수록 늘어난다', () => {
    const n = RANKS.map((r) => { let s = 0; for (let i = 0; i < 10; i++) s += simulateDay(r, 10, PLAYERS.avg, 7 + i).spawned; return s / 10; });
    for (let i = 1; i < n.length; i++) expect(n[i]).toBeGreaterThanOrEqual(n[i - 1]);
    expect(n[n.length - 1]).toBeGreaterThan(n[0] * 1.3);
  });
});

describe('밸런스: 등급이 S/D로 몰리지 않는다', () => {
  it('보통 숙련 플레이어: 모든 직급에서 S와 D의 합이 절반 미만, A~C가 대부분', () => {
    for (const r of RANKS) {
      const g = dist(r, 10, 'avg');
      expect(g.S + g.D, `${r} ${JSON.stringify(g)}`).toBeLessThan(RUNS * 0.55);
      expect(g.D, `${r} ${JSON.stringify(g)}`).toBeLessThanOrEqual(RUNS * 0.2);
    }
  });
  it('첫날(1일차)에도 보통 플레이어가 D로 몰리지 않는다', () => {
    const g = dist('RESEARCHER', 1, 'avg');
    expect(g.D).toBeLessThanOrEqual(RUNS * 0.2);
    expect(g.S).toBeLessThan(RUNS * 0.6);
  });
  it('빠른 플레이어는 대체로 S/A, 느린 초보는 B/C 근처 (초반 직급)', () => {
    const fast = dist('SENIOR', 10, 'fast'); expect(fast.S + fast.A).toBeGreaterThanOrEqual(RUNS * 0.8);
    const slow = dist('RESEARCHER', 10, 'slow'); expect(slow.B + slow.C).toBeGreaterThanOrEqual(RUNS * 0.6); expect(slow.D).toBeLessThanOrEqual(RUNS * 0.25);
  });
  it('상사가 가장 큰 업무 1개를 가져가도 대부분 D가 아니다', () => {
    for (const r of RANKS) {
      const g = dist(r, 10, 'avg', 1);
      expect(g.D, `${r} ${JSON.stringify(g)}`).toBeLessThanOrEqual(RUNS * 0.2);
    }
  });
});

describe('밸런스: 상사 처리 감점', () => {
  it('업무 가치의 절반만 감점한다 (못 번 점수와 이중으로 깎이지 않게)', () => {
    expect(takenPenalty(80)).toBe(40);
    expect(takenPenalty(5)).toBe(3);
  });
});
