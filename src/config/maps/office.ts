/**
 * 사무실 맵 30x17 (임시 배치). 아래쪽(GARAGE_TOP 행부터)은 "차고지"로 가정하고 바닥 색만 다르게 구분한다 (맵 전환 없음).
 * 부하 자리(U)는 최대 14개이고 직급별 TO만큼만 열린다 (나머지는 잠김).
 * 시설은 직급별 최대치가 배치돼 있고, 직급이 낮으면 일부가 잠긴 자리로 보인다 (STATION_COUNTS).
 * 문자 의미는 systems/Grid.ts CHAR_TO_TILE 참고.
 */
export const GARAGE_TOP = 10;
export const OFFICE_MAP: readonly string[] = [
  "##############D###############",
  "#............................#",
  "#.II..P.P.P.P.P.P.B.B.B..S...#",
  "#............................#",
  "#............................#",
  "#.............U.U.U.U.U.U.U.U#",
  "#............................#",
  "#C................U.U.U.U.U.U#",
  "#............................#",
  "#............................#",
  "#gggggggggggggggggggggggggggg#",
  "#gggggggggggggggggggggggggggg#",
  "#gggggggVgggggVgggggVgggggggg#",
  "#gggggggggggggggggggggggggggg#",
  "#gggggggggggggggggggggggggggg#",
  "#gggggggggggggggggggggggggggg#",
  "##############################",
];
export const OFFICE_START = { x: 14, y: 8 };
