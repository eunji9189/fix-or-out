/**
 * 사무실과 차고지를 한 화면에 배치한다. V는 2x2 시험 차량의 왼쪽 위 칸이다.
 * 부하 자리(U)는 최대 14개이고 직급별 TO만큼만 열린다 (나머지는 잠김).
 * 시설은 직급별 최대치가 배치돼 있고, 직급이 낮으면 일부가 잠긴 자리로 보인다 (STATION_COUNTS).
 * 실내의 #은 배경에 그려진 가구와 화분이 차지하는 칸이다.
 * 문자 의미는 systems/Grid.ts CHAR_TO_TILE 참고.
 */
export const OFFICE_CELL_SIZE = 20;
export const GARAGE_TOP = 8;
export const OFFICE_MAP: readonly string[] = [
  "############D###########",
  "#......................#",
  "#.II.PP.PP.PP..BB.B..S.#",
  "#......................#",
  "##C#.....UU.UU.UU.UU.#.#",
  "#....................###",
  "###.##......UU.UU.UU.#.#",
  "#......................#",
  "#gggggggggggggggggggggg#",
  "###g#ggVgggVgggVgggg####",
  "###ggggggggggggggggg##g#",
  "#gggggggggggggggggggggg#",
  "########################",
];
export const OFFICE_START = { x: 9, y: 6 };
export const BOSS_HOME = { x: 21, y: 1 }; // 상사 책상(S) 바로 윗 칸
export const CLIENT_POS = { x: 12, y: 1 };
