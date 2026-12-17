import { OFFICE_CELL_SIZE } from './office';

/**
 * 배경 그림 속 가구의 실제 위치. 배경은 960x520(그림 한 칸 = 40px)이고, 키는 "x,y" 칸 좌표다.
 * 강조 테두리와 잠금 표시를 칸 전체가 아니라 가구 모양대로 그리는 데 쓴다.
 */
type ImgRect = readonly [x0: number, y0: number, x1: number, y1: number];
const IMG_PX_PER_CELL = 40;

// 네 테마에서 공통으로 쓰는 상사 의자 중심과 책상 상판의 뒤쪽 가장자리 (게임 좌표).
export const BOSS_SEAT = { centerX: 432, deskTopY: 50 };

const pc = (cx: number): ImgRect => [cx - 18, 93, cx + 18, 133];
const cabinet = (x0: number): ImgRect => [x0, 88, x0 + 28, 132];
const topSeat = (cx: number): ImgRect => [cx - 17, 153, cx + 17, 234];
const bottomSeat = (cx: number): ImgRect => [cx - 17, 243, cx + 17, 319];

const RECTS: Record<string, ImgRect> = {
  '2,2': pc(82), '3,2': pc(126),
  '5,2': pc(206), '6,2': pc(251), '8,2': pc(332), '9,2': pc(377), '11,2': pc(457), '12,2': pc(499),
  '15,2': cabinet(599), '16,2': cabinet(644), '18,2': cabinet(727),
  '21,3': [828, 84, 908, 130],
  '3,7': [50, 155, 226, 298],
  '11,4': topSeat(450), '13,4': topSeat(537), '17,4': topSeat(679), '19,4': topSeat(766),
  '11,7': bottomSeat(450), '13,7': bottomSeat(537), '17,7': bottomSeat(679), '19,7': bottomSeat(766),
  '7,9': [272, 377, 363, 475], '11,9': [433, 377, 525, 475], '15,9': [593, 377, 685, 475],
};

export interface WorldRect { x: number; y: number; w: number; h: number }

/** 게임 좌표(칸 = OFFICE_CELL_SIZE)로 바꾼 가구 영역. 없으면 undefined. */
export function artRect(x: number, y: number): WorldRect | undefined {
  const r = RECTS[`${x},${y}`];
  if (!r) return undefined;
  const k = OFFICE_CELL_SIZE / IMG_PX_PER_CELL;
  return { x: r[0] * k, y: r[1] * k, w: (r[2] - r[0]) * k, h: (r[3] - r[1]) * k };
}
