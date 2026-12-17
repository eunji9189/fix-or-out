/**
 * 사무실과 차고지를 한 화면에 배치한다. V는 2x2 시험 차량의 왼쪽 위 칸이다.
 * 부하 자리(U)는 기본 8석이고, 직원이 더 있으면 보조석을 추가한다.
 * 시설은 직급별 최대치가 배치돼 있고, 직급이 낮으면 일부가 잠긴 자리로 보인다 (STATION_COUNTS).
 * 실내의 #은 배경에 그려진 가구와 화분이 차지하는 칸이다.
 * 문자 의미는 systems/Grid.ts CHAR_TO_TILE 참고.
 */
export const OFFICE_CELL_SIZE = 20;
export const GARAGE_TOP = 8;
export const OFFICE_MAP: readonly string[] = [
  "############D###########",
  "##########....##########",
  "##II.PP#PP#PP..BB#B#..##",
  "#....................S##",
  "######....#U#U#.#U#U####",
  "######....#####.########",
  "######....#####.######.#",
  "###C##....#U#U#.#U#U#..#",
  "#gggggggggggggggggggggg#",
  "###g#ggVgggVgggVgggg####",
  "###ggggggggggggggggg####",
  "###ggggggggggggggggg####",
  "########################",
];
export const OFFICE_START = { x: 8, y: 6 };
export const BOSS_HOME = { x: 21, y: 2 }; // 상사 책상(S) 뒤 의자
export const CLIENT_POS = { x: 12, y: 1 };

/** 8석 밖의 보조석은 배경에 가구가 없어서 책상 그림을 직접 얹는다. */
export const OVERFLOW_DESKS = [{ x: 6, y: 4 }, { x: 8, y: 4 }, { x: 6, y: 7 }, { x: 8, y: 7 }] as const;

export function officeMapForStaff(staffCount: number): readonly string[] {
  const overflow = OVERFLOW_DESKS.slice(0, Math.max(0, staffCount - 8));
  if (overflow.length === 0) return OFFICE_MAP;
  const rows = [...OFFICE_MAP];
  for (const { x, y } of overflow) {
    rows[y] = rows[y].slice(0, x) + 'U' + rows[y].slice(x + 1);
  }
  return rows;
}
