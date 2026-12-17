/**
 * 뽑기 전용 코스튬 세트 7종 (시안: tools/art-concepts/costume.html, 2026-12-17 컨펌).
 * PixelArt.drawChar가 기본 몸을 그린 뒤 이 레이어를 얹는다.
 *   under: 몸 뒤 (망토, 꼬리) - 빈 칸에만 찍힌다
 *   over : 몸 위 (후드, 투구, 모자, 장식)
 * 전용 머리 격자는 HairArt.ts (c_ 로 시작하는 id).
 */
import type { CharLook } from './PixelArt';
import { Px, shade } from './Px';

export type CostumeView = 'down' | 'left' | 'up';
export type CostumeGender = 'M' | 'F';
export interface CostumeCtx { px: Px; f: CostumeView; frame: number; o: number; ty: number; lUp: number; rUp: number; g: CostumeGender; skin: string }
export interface CostumeDef {
  id: string; label: string; note: string;
  look: Partial<CharLook>;
  lookM?: Partial<CharLook>; // 남자일 때 덮어쓸 색 (아이돌: 하늘색)
  hair: Record<CostumeGender, string>; // 코스튬 전용 머리 id (HairArt)
  /** hat: 내 머리일 때 머리 장식(리본 등)을 숨김, hood: 장식 + 몸 뒤로 내려오는 긴 머리까지 숨김 (앞머리는 남김) */
  cover?: 'hat' | 'hood';
  under?: (c: CostumeCtx) => void;
  over?: (c: CostumeCtx) => void;
}
type C = CostumeCtx;

// ---------------- 공통 도구 ----------------
/** 모서리를 깎은 사각형 모양 판정 */
const inRR = (x: number, y: number, rx: number, ry: number, w: number, h: number, r: number): boolean => {
  const i = x - rx, j = y - ry;
  if (i < 0 || j < 0 || i >= w || j >= h) return false;
  return Math.min(i, w - 1 - i) + Math.min(j, h - 1 - j) >= r;
};
/** 후드/투구 껍데기: 바깥 rrect를 칠하고 얼굴 구멍을 뚫은 뒤, 구멍 테두리를 rim 색으로 */
function shell(px: Px, outer: [number, number, number, number, number], hole: [number, number, number, number, number] | null, color: string, rim: string): void {
  const [ox, oy, ow, oh, or] = outer;
  for (let y = oy; y < oy + oh; y++) for (let x = ox; x < ox + ow; x++) {
    if (!inRR(x, y, ox, oy, ow, oh, or)) continue;
    if (hole && inRR(x, y, ...hole)) continue;
    px.set(x, y, color);
  }
  if (!hole) return;
  for (let y = oy; y < oy + oh; y++) for (let x = ox; x < ox + ow; x++) {
    if (px.get(x, y) !== color) continue;
    if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => inRR(x + dx, y + dy, ...hole))) px.set(x, y, rim);
  }
}
/** 문자 격자 찍기 (. 은 건너뜀) */
function grid(px: Px, x0: number, y0: number, rows: string[], pal: Record<string, string>): void {
  rows.forEach((row, j) => { for (let i = 0; i < row.length; i++) { const c = pal[row[i]]; if (c) px.set(x0 + i, y0 + j, c); } });
}
/** 앞치마형 치마: from 줄부터 허리 아래까지 퍼지는 모양 */
function skirt(px: Px, c: C, from: number, color: string, hem: string, hemTex?: string): void {
  for (let y = from; y <= 27; y++) {
    const wide = y - from >= 2;
    if (c.f === 'left') px.rect(wide ? 6 : 7, y, wide ? 11 : 10, 1, color);
    else px.rect(wide ? 6 : 7, y, wide ? 12 : 10, 1, color);
  }
  const x0 = 6, w = c.f === 'left' ? 11 : 12;
  for (let x = x0; x < x0 + w; x++) px.set(x, 27, hemTex && x % 2 ? hemTex : hem);
}

// ---------------- 코스튬 7종 ----------------
const PINK = '#ff6fae', GOLD = '#ffd56b', WHITE = '#fbf7f4';
const RED = '#d8312c', FUR = '#fbf6ef', FUR2 = '#dcd3cc';
const BRONZE = '#eaa62c', BRONZE_D = '#a0620f', BRONZE_L = '#ffe27a', CAPE = '#b8262e', LEATHER = '#8a4a2a', LEATHER_D = '#5e3220';
const DINO = '#6cbf5a', DINO_D = '#3f8a3a', BELLY = '#f3e6b0', SPIKE = '#ffa23a';
const MOUSE = '#f7d33c', MOUSE_D = '#c99a1c', TIP = '#2c2433', CHEEK = '#ec4a3c', BROWN = '#8a5a2a';
const ROBO = '#f6f8fb', ROBO_G = '#b9c2cf', ROBO_D = '#2a2e38', LED = '#5fd8ff', LG_RED = '#c4003a';

const SKY = '#7cc8f0';

export const COSTUMES: readonly CostumeDef[] = [
  {
    id: 'gacha_idol', label: '아이돌 코스튬', note: '여: 핑크 무대 재킷 + 프릴 치마 / 남: 하늘색 무대 코트 + 흰 바지. 금색 견장, 헤드셋 마이크',
    hair: { M: 'c_idol_m', F: 'c_idol_f' },
    look: { shirt: PINK, accent: GOLD, pants: '#fde6f0', shoes: WHITE, shoeTrim: PINK },
    lookM: { shirt: SKY, pants: '#f4f6fa', crease: '#d6e6f4', shoeTrim: SKY },
    over: (c) => {
      const { px, f, o, ty, g } = c;
      const SPARK = '#fff6c2', TRIM = g === 'M' ? '#bfe6fb' : '#ff9ccc', MIC = '#3a3a44';
      const coatTails = (): void => { // 남자: 치마 대신 양옆으로 갈라진 무대 코트 자락
        if (f === 'down') px.rect(7, ty + 7, 2, 28 - ty - 7, SKY).rect(15, ty + 7, 2, 28 - ty - 7, SKY).set(7, 27, GOLD).set(16, 27, GOLD);
        else if (f === 'left') px.rect(13, ty + 7, 3, 28 - ty - 7, SKY).set(15, 27, GOLD);
        else px.rect(7, ty + 7, 10, 28 - ty - 7, SKY).rect(11, ty + 8, 2, 27 - ty - 7, '#3f8fc4').rect(7, 27, 10, 1, GOLD);
      };
      if (f === 'down') {
        px.rect(6, ty, 2, 1, GOLD).rect(16, ty, 2, 1, GOLD).set(6, ty + 1, GOLD).set(17, ty + 1, GOLD); // 견장
        if (g === 'M') {
          px.rect(11, ty, 2, 6, WHITE).set(11, ty + 2, GOLD).set(11, ty + 4, GOLD).set(10, ty, TRIM).set(13, ty, TRIM); // 흰 셔츠 + 금단추
          px.set(9, ty + 3, SPARK).set(14, ty + 4, SPARK);
          coatTails();
        } else {
          px.set(10, ty, WHITE).set(13, ty, WHITE).set(11, ty, '#ffd2e6').set(12, ty, '#ffd2e6').set(10, ty + 1, WHITE).set(13, ty + 1, WHITE); // 리본
          px.set(9, ty + 3, SPARK).set(14, ty + 4, SPARK).set(11, ty + 5, SPARK);
          skirt(px, c, ty + 6, WHITE, TRIM, WHITE);
        }
        px.set(5, 12 + o, MIC).set(5, 13 + o, MIC).set(6, 14 + o, MIC).set(7, 15 + o, MIC).set(8, 15 + o, TIP); // 마이크
      } else if (f === 'left') {
        px.rect(11, ty, 2, 1, GOLD).set(10, ty + 3, SPARK).set(13, ty + 5, SPARK);
        if (g === 'M') { px.rect(8, ty, 1, 6, WHITE).set(8, ty + 2, GOLD).set(8, ty + 4, GOLD); coatTails(); }
        else { px.set(8, ty, WHITE).set(8, ty + 1, WHITE); skirt(px, c, ty + 6, WHITE, TRIM, WHITE); }
        px.set(11, 13 + o, MIC).set(10, 14 + o, MIC).set(9, 15 + o, MIC).set(8, 15 + o, MIC).set(7, 15 + o, TIP);
      } else {
        px.rect(6, ty, 2, 1, GOLD).rect(16, ty, 2, 1, GOLD).set(10, ty + 2, SPARK).set(14, ty + 4, SPARK);
        if (g === 'M') coatTails();
        else { skirt(px, c, ty + 6, WHITE, TRIM, WHITE); grid(px, 10, ty + 5, ['p..p', 'pppp', 'p..p'], { p: TRIM }); }
      }
    },
  },
  {
    id: 'gacha_santa', cover: 'hat', label: '산타걸 코스튬', note: '털 장식 빨간 원피스 + 금 버클 벨트, 롱부츠. 여: 오프숄더 + 빨간 토끼 귀 머리띠 / 남: 축 처진 산타 모자와 방울',
    hair: { M: 'c_santa_m', F: 'c_santa_f' },
    look: { shirt: RED, accent: FUR, pants: '#f4efe9', shoes: '#2a2228' },
    over: (c) => {
      const { px, f, o, ty, g, skin } = c;
      const fur = (x: number, y: number, w: number): void => { for (let i = 0; i < w; i++) px.set(x + i, y, (x + i) % 2 ? FUR2 : FUR); };
      const RD = '#9a1c22', INNER = '#ffb3c6', BOOT = '#2a2228';
      const skinD = shade(skin, -0.12);
      const F = g === 'F';
      // 여: 빨간 토끼 귀 머리띠 (귀 안쪽 분홍, 오른쪽 귀 밑에 털 방울)
      const bunny = (): void => {
        if (f === 'down') {
          grid(px, 6, o - 1, ['RR.', 'RpR', 'RpR', '.RpR', '.RpR'], { R: RED, p: INNER });
          grid(px, 14, o - 1, ['..RR', '.RpR', '.RpR', 'RpR.', 'RpR.'], { R: RED, p: INNER });
          px.rect(5, 4 + o, 14, 1, RED).set(4, 5 + o, RED).set(19, 5 + o, RED).rect(8, 4 + o, 3, 1, '#ff6a6a');
          grid(px, 16, 4 + o, ['ww', 'wg'], { w: FUR, g: FUR2 });
        } else if (f === 'left') {
          grid(px, 9, o - 1, ['..RR.', '.RRpR', 'RpRpR', 'RpRpR', '.RpR.'], { R: RED, p: INNER });
          px.rect(6, 4 + o, 13, 1, RED).set(18, 5 + o, RED);
          grid(px, 13, 4 + o, ['ww', 'wg'], { w: FUR, g: FUR2 });
        } else {
          grid(px, 6, o - 1, ['RR.', 'RDR', 'RDR', '.RDR', '.RDR'], { R: RED, D: RD });
          grid(px, 14, o - 1, ['..RR', '.RDR', '.RDR', 'RDR.', 'RDR.'], { R: RED, D: RD });
          px.rect(5, 4 + o, 14, 1, RED).set(4, 5 + o, RED).set(19, 5 + o, RED);
          grid(px, 6, 4 + o, ['ww', 'gw'], { w: FUR, g: FUR2 });
        }
      };
      if (f === 'down') {
        if (F) { // 오프숄더: 어깨와 쇄골이 드러나고 털 띠가 팔 위를 가로지른다
          px.rect(7, ty, 10, 2, skin).set(6, ty + 1, skin).set(17, ty + 1, skin).set(9, ty + 1, skinD).set(14, ty + 1, skinD);
          fur(6, ty + 2, 12); px.rect(11, ty + 3, 2, 2, FUR);
        } else { fur(6, ty, 12); px.rect(11, ty + 1, 2, 4, FUR); }
        px.rect(7, ty + 5, 10, 1, BOOT).rect(11, ty + 5, 2, 1, GOLD);
        skirt(px, c, ty + 6, RED, FUR, FUR2);
        px.set(6, ty + 6 - (c.frame === 1 ? 1 : 0), FUR).set(17, ty + 6 - (c.frame === 2 ? 1 : 0), FUR); // 소매 털
        px.rect(8, 29 - c.lUp, 3, 1, BOOT).rect(13, 29 - c.rUp, 3, 1, BOOT); // 롱부츠
        if (F) bunny();
        else { // 모자: 빨간 캡 + 오른쪽으로 처진 끝 + 방울 + 털 띠
          for (let y = o; y < o + 5; y++) for (let x = 6; x < 18; x++) if (inRR(x, y, 6, o, 12, 5, 3)) px.set(x, y, RED);
          px.rect(16, 1 + o, 3, 2, RED).rect(18, 2 + o, 2, 2, RED);
          grid(px, 19, 3 + o, ['ww', 'wg'], { w: FUR, g: FUR2 });
          fur(5, 4 + o, 14); fur(5, 5 + o, 14);
        }
      } else if (f === 'left') {
        if (F) { px.rect(8, ty, 8, 2, skin).set(9, ty + 1, skinD); fur(8, ty + 2, 8); px.rect(8, ty + 3, 1, 2, FUR); }
        else { fur(8, ty, 8); px.rect(8, ty + 1, 1, 4, FUR); }
        px.rect(8, ty + 5, 8, 1, BOOT).set(8, ty + 5, GOLD);
        skirt(px, c, ty + 6, RED, FUR, FUR2);
        if (F) bunny();
        else {
          for (let y = o; y < o + 5; y++) for (let x = 6; x < 19; x++) if (inRR(x, y, 6, o, 13, 5, 3)) px.set(x, y, RED);
          px.rect(17, 2 + o, 3, 2, RED).rect(19, 3 + o, 2, 3, RED);
          grid(px, 20, 5 + o, ['ww', 'wg'], { w: FUR, g: FUR2 });
          fur(5, 4 + o, 15); fur(5, 5 + o, 15);
        }
      } else {
        if (F) { px.rect(7, ty, 10, 2, skin).set(6, ty + 1, skin).set(17, ty + 1, skin); fur(6, ty + 2, 12); }
        else fur(6, ty, 12);
        px.rect(7, ty + 5, 10, 1, BOOT);
        skirt(px, c, ty + 6, RED, FUR, FUR2);
        px.rect(8, 29 - c.lUp, 3, 1, BOOT).rect(13, 29 - c.rUp, 3, 1, BOOT);
        if (F) bunny();
        else {
          for (let y = o; y < o + 6; y++) for (let x = 6; x < 18; x++) if (inRR(x, y, 6, o, 12, 6, 3)) px.set(x, y, RED);
          px.rect(5, 1 + o, 3, 2, RED).rect(4, 2 + o, 2, 2, RED);
          grid(px, 3, 3 + o, ['ww', 'gw'], { w: FUR, g: FUR2 });
          fur(5, 5 + o, 14);
        }
      }
    },
  },
  {
    id: 'gacha_suit', label: '수트 코스튬', note: '블랙 턱시도: 새틴 라펠, 나비넥타이, 흰 행커치프, 뒤로 갈라진 연미복 꼬리, 광나는 구두',
    hair: { M: 'c_suit_m', F: 'c_suit_f' },
    look: { shirt: '#1d2030', pants: '#1d2030', crease: '#3a3f55', shoes: '#141418', shoeTrim: '#9aa3b8' },
    over: (c) => {
      const { px, f, ty } = c;
      const SAT = '#4a5070', B = '#121218';
      if (f === 'down') {
        px.rect(10, ty, 4, 4, WHITE).set(10, ty + 3, null).set(13, ty + 3, null); // 셔츠 V
        px.set(10, ty, B).set(11, ty, '#3a3a44').set(12, ty, '#3a3a44').set(13, ty, B).set(10, ty + 1, B).set(13, ty + 1, B); // 나비넥타이
        px.set(11, ty + 2, B).set(11, ty + 3, B);
        px.set(9, ty + 1, SAT).set(9, ty + 2, SAT).set(10, ty + 3, SAT).set(14, ty + 1, SAT).set(14, ty + 2, SAT).set(13, ty + 3, SAT); // 라펠
        px.set(12, ty + 5, SAT);
        px.set(14, ty + 4, WHITE).set(15, ty + 4, WHITE).set(15, ty + 3, WHITE); // 행커치프
        px.set(6, ty + 6 - (c.frame === 1 ? 1 : 0), WHITE).set(17, ty + 6 - (c.frame === 2 ? 1 : 0), WHITE); // 셔츠 소매
        px.rect(7, 27, 1, 2, '#1d2030').rect(16, 27, 1, 2, '#1d2030'); // 연미복 꼬리 끝
      } else if (f === 'left') {
        px.rect(8, ty, 2, 4, WHITE).set(8, ty, B).set(9, ty, B).set(8, ty + 1, B);
        px.rect(10, ty + 1, 1, 3, SAT);
        px.set(11 + (c.frame === 0 ? 0 : c.frame === 1 ? -1 : 1), ty + 6, WHITE);
        px.rect(14, 26, 3, 3, '#1d2030').set(16, 29, '#1d2030'); // 뒤로 빠진 꼬리
      } else {
        px.rect(9, ty, 6, 1, SAT);
        px.rect(9, 27, 2, 2, '#1d2030').rect(13, 27, 2, 2, '#1d2030').set(9, 29, '#1d2030').set(14, 29, '#1d2030');
        px.rect(11, 24, 2, 3, '#14161f'); // 꼬리 트임
      }
    },
  },
  {
    id: 'gacha_athena', cover: 'hat', label: '아테네 장군 코스튬', note: '청동 코린트식 투구 + 붉은 말총 장식, 근육 흉갑, 어깨 보호대, 가죽 띠 치마, 붉은 망토',
    hair: { M: 'c_athena_m', F: 'c_athena_f' },
    look: { shirt: BRONZE, accent: BRONZE_L, pants: '#c89a52', shoes: '#7a4a2a', shoeTrim: '#5e3220' },
    under: (c) => {
      const { px, f, ty } = c;
      if (f === 'down') { px.rect(5, ty, 1, 28 - ty, CAPE).rect(18, ty, 1, 28 - ty, CAPE).rect(4, ty + 4, 1, 24 - ty, CAPE).rect(19, ty + 4, 1, 24 - ty, CAPE); }
      else if (f === 'left') { px.rect(14, ty, 4, 28 - ty, CAPE).rect(17, ty + 4, 2, 24 - ty, CAPE); }
      else px.rect(5, ty, 14, 29 - ty, CAPE);
    },
    over: (c) => {
      const { px, f, o, ty } = c;
      const straps = (x0: number, w: number): void => {
        for (let y = ty + 7; y <= 27; y++) for (let x = x0; x < x0 + w; x++) {
          if (y === 27 && x % 2) continue;
          px.set(x, y, x % 2 ? LEATHER_D : LEATHER);
        }
      };
      if (f === 'down') {
        px.rect(5, ty, 3, 2, BRONZE_D).rect(16, ty, 3, 2, BRONZE_D).set(6, ty, BRONZE_L).set(17, ty, BRONZE_L); // 어깨
        px.set(9, ty + 2, BRONZE_D).set(10, ty + 3, BRONZE_D).set(14, ty + 2, BRONZE_D).set(13, ty + 3, BRONZE_D).set(11, ty + 4, BRONZE_D).set(12, ty + 4, BRONZE_D).set(11, ty + 5, BRONZE_D).set(9, ty + 1, BRONZE_L).set(14, ty + 1, BRONZE_L);
        px.rect(7, ty + 6, 10, 1, LEATHER_D).set(11, ty + 6, GOLD);
        straps(7, 10);
        // 투구: 돔 + 눈썹 테 + 볼 가리개 + 코 가리개 + 말총
        for (let y = o; y < o + 9; y++) for (let x = 5; x < 19; x++) if (inRR(x, y, 5, o, 14, 9, 4)) px.set(x, y, BRONZE);
        px.rect(6, 8 + o, 12, 1, BRONZE_D).rect(8, 2 + o, 3, 1, BRONZE_L);
        px.rect(5, 9 + o, 2, 6, BRONZE).rect(17, 9 + o, 2, 6, BRONZE).rect(7, 9 + o, 1, 3, BRONZE).rect(16, 9 + o, 1, 3, BRONZE).set(5, 9 + o, BRONZE_D).set(18, 9 + o, BRONZE_D);
        px.rect(11, 9 + o, 2, 2, BRONZE_D);
        px.rect(10, o - 1, 4, 3, CAPE).rect(11, o - 1, 1, 3, '#e04a4a');
      } else if (f === 'left') {
        px.rect(10, ty, 4, 2, BRONZE_D).set(11, ty, BRONZE_L);
        px.set(9, ty + 2, BRONZE_D).set(9, ty + 4, BRONZE_D).set(8, ty + 1, BRONZE_L);
        px.rect(8, ty + 6, 8, 1, LEATHER_D);
        straps(8, 8);
        for (let y = o; y < o + 9; y++) for (let x = 5; x < 19; x++) if (inRR(x, y, 5, o, 14, 9, 4)) px.set(x, y, BRONZE);
        px.rect(4, 8 + o, 8, 1, BRONZE_D).rect(12, 9 + o, 6, 6, BRONZE).rect(12, 9 + o, 1, 6, BRONZE_D).set(4, 9 + o, BRONZE).set(4, 10 + o, BRONZE);
        px.rect(13, 12 + o, 2, 1, BRONZE_D).rect(8, 2 + o, 3, 1, BRONZE_L);
        grid(px, 7, o - 1, ['.rrrrrrrr....', 'rRRRRRRRRrr..', '.........rrrr', '...........rr'], { r: CAPE, R: '#e04a4a' }); // 말총이 뒤로 흐른다
      } else {
        px.rect(5, ty, 3, 2, BRONZE_D).rect(16, ty, 3, 2, BRONZE_D);
        px.rect(7, ty + 6, 10, 1, LEATHER_D);
        straps(7, 10);
        for (let y = o; y < o + 15; y++) for (let x = 5; x < 19; x++) if (inRR(x, y, 5, o, 14, 15, 4)) px.set(x, y, BRONZE);
        px.rect(7, 13 + o, 10, 1, BRONZE_D).rect(8, 2 + o, 8, 1, BRONZE_L);
        px.rect(10, o - 1, 4, 3, CAPE).rect(11, 2 + o, 2, 8, CAPE).rect(11, o - 1, 1, 10, '#e04a4a');
      }
    },
  },
  {
    id: 'gacha_dino', cover: 'hood', label: '공룡 잠옷 코스튬', note: '이빨 달린 초록 후드(얼굴·앞머리는 보임), 주황 등가시, 크림색 배, 꼬리, 발톱 슬리퍼',
    hair: { M: 'c_dino', F: 'c_dino' },
    look: { shirt: DINO, accent: BELLY, pants: DINO, shoes: '#5aa64a', shoeTrim: WHITE },
    under: (c) => {
      const { px, f, ty } = c;
      if (f === 'down') { px.rect(18, ty + 5, 2, 4, DINO).rect(20, ty + 7, 1, 2, DINO).set(19, ty + 4, SPIKE); }
      else if (f === 'left') { grid(px, 15, ty + 4, ['..s.....', 'gggs....', 'ggggggs.', 'gggggggg', '..gggggg'], { g: DINO, s: SPIKE }); }
      else px.rect(10, 26, 4, 4, DINO).rect(11, 30, 2, 1, DINO);
    },
    over: (c) => {
      const { px, f, o, ty } = c;
      if (f === 'down') {
        shell(px, [4, o, 16, 18, 5], [7, 8 + o, 10, 9, 2], DINO, DINO_D);
        grid(px, 8, 7 + o, ['wwwwwwww', 'w.w..w.w'], { w: WHITE }); // 이빨
        grid(px, 7, 3 + o, ['wk......kw'], { w: WHITE, k: TIP }); // 후드 눈
        grid(px, 10, o - 1, ['.ss.', 'ssss'], { s: SPIKE }); px.set(7, o + 1, SPIKE).set(16, o + 1, SPIKE);
        px.rect(9, ty + 2, 6, 5, BELLY).rect(9, ty + 4, 6, 1, '#d9c98e').set(9, ty + 2, DINO).set(14, ty + 2, DINO);
      } else if (f === 'left') {
        shell(px, [5, o, 16, 18, 5], [3, 8 + o, 9, 9, 2], DINO, DINO_D);
        grid(px, 2, 5 + o, ['.gggg', 'ggggg', 'wwwww', 'w.w.w'], { g: DINO, w: WHITE }); // 윗턱이 앞으로
        px.set(4, 5 + o, WHITE).set(5, 5 + o, TIP);
        grid(px, 9, o - 1, ['..s..s....', '.sss.sss.s', '.........ss', '..........s'], { s: SPIKE });
        for (let y = ty; y < ty + 7; y += 2) px.set(16, y, SPIKE);
        px.rect(8, ty + 2, 2, 5, BELLY);
      } else {
        shell(px, [4, o, 16, 18, 5], null, DINO, DINO_D);
        px.rect(9, 3 + o, 6, 1, '#8ad478');
        for (let y = o - 1; y < ty + 8; y += 2) px.rect(11, y, 2, 1, SPIKE);
      }
    },
  },
  {
    id: 'gacha_mouse', cover: 'hood', label: '노란 전기쥐 잠옷', note: '노란 후드 + 끝이 검은 긴 귀, 빨간 볼, 등의 갈색 줄무늬, 번개 꼬리',
    hair: { M: 'c_mouse', F: 'c_mouse' },
    look: { shirt: MOUSE, accent: BROWN, pants: MOUSE, shoes: '#e8b82a' },
    under: (c) => {
      const { px, f, ty } = c;
      const bolt = ['...yy', '..yyy', '..yy.', '.yyyy', '..yy.', '.yy..', 'bb...'];
      if (f === 'down') grid(px, 17, ty + 1, bolt, { y: MOUSE, b: BROWN });
      else if (f === 'left') grid(px, 15, ty - 1, ['....yyy', '...yyyy', '...yyy.', '..yyyyy', '...yyy.', '..yyy..', '.yy....', 'bb.....'], { y: MOUSE, b: BROWN });
      else grid(px, 13, ty + 2, bolt, { y: MOUSE, b: BROWN });
    },
    over: (c) => {
      const { px, f, o, ty } = c;
      const ear = (x: number, y: number, dir: 1 | -1): void => {
        // 아래(후드 쪽)부터 노랑 3줄, 끝 2줄 검정. 대각선으로 바깥 위를 향한다.
        ['yy', 'yy', 'yy', 'kk', 'kk'].forEach((r, j) => grid(px, x - j * dir, y + 4 - j, [r], { k: TIP, y: MOUSE }));
      };
      if (f === 'down') {
        shell(px, [4, o, 16, 18, 5], [7, 8 + o, 10, 9, 2], MOUSE, MOUSE_D);
        ear(5, o - 1, 1); ear(17, o - 1, -1);
        px.rect(7, 14 + o, 2, 2, CHEEK).rect(15, 14 + o, 2, 2, CHEEK);
      } else if (f === 'left') {
        shell(px, [5, o, 16, 18, 5], [3, 8 + o, 9, 9, 2], MOUSE, MOUSE_D);
        grid(px, 12, o - 1, ['.......kk', '.....kkk.', '...yyy...', '..yyy....', '.yyy.....'], { k: TIP, y: MOUSE });
        px.rect(6, 14 + o, 2, 2, CHEEK);
        px.set(15, ty + 2, BROWN).set(15, ty + 4, BROWN);
      } else {
        shell(px, [4, o, 16, 18, 5], null, MOUSE, MOUSE_D);
        ear(5, o - 1, 1); ear(17, o - 1, -1);
        px.rect(8, ty + 2, 8, 1, BROWN).rect(8, ty + 4, 8, 1, BROWN);
      }
    },
  },
  {
    id: 'gacha_cloi', cover: 'hood', label: 'LG전자 클로이 코스튬', note: '흰 로봇 헬멧(얼굴이 화면처럼 보이는 검은 테), 하늘색 LED 귀, 가슴 화면에 웃는 눈, LG 레드 포인트',
    hair: { M: 'c_cloi', F: 'c_cloi' },
    look: { shirt: ROBO, accent: ROBO_G, pants: '#e4e8ef', shoes: ROBO_G, shoeTrim: LED },
    over: (c) => {
      const { px, f, o, ty } = c;
      if (f === 'down') {
        shell(px, [4, o, 16, 17, 6], [7, 8 + o, 10, 9, 2], ROBO, ROBO_D);
        px.rect(8, 1 + o, 4, 1, '#ffffff');
        px.rect(3, 10 + o, 2, 4, ROBO_G).set(3, 11 + o, LED).set(3, 12 + o, LED).rect(19, 10 + o, 2, 4, ROBO_G).set(20, 11 + o, LED).set(20, 12 + o, LED);
        px.rect(9, ty + 2, 6, 4, ROBO_D).rect(10, ty + 3, 1, 1, LED).rect(13, ty + 3, 1, 1, LED).set(11, ty + 4, LED).set(12, ty + 4, LED).set(9, ty + 3, LED).set(14, ty + 3, LED);
        px.rect(7, ty + 7, 10, 1, ROBO_G).set(6, ty, ROBO_G).set(17, ty, ROBO_G).set(15, ty + 1, LG_RED);
      } else if (f === 'left') {
        shell(px, [5, o, 16, 17, 6], [3, 8 + o, 9, 9, 2], ROBO, ROBO_D);
        px.rect(9, 1 + o, 4, 1, '#ffffff');
        px.rect(13, 10 + o, 3, 4, ROBO_G).set(14, 11 + o, LED).set(14, 12 + o, LED);
        px.rect(8, ty + 2, 2, 4, ROBO_D).set(8, ty + 3, LED);
        px.rect(8, ty + 7, 8, 1, ROBO_G);
      } else {
        shell(px, [4, o, 16, 17, 6], null, ROBO, ROBO_D);
        px.rect(8, 2 + o, 8, 1, '#ffffff');
        px.rect(3, 10 + o, 2, 4, ROBO_G).rect(19, 10 + o, 2, 4, ROBO_G);
        for (let y = ty + 2; y < ty + 6; y += 2) px.rect(9, y, 6, 1, ROBO_G);
        px.set(12, 13 + o, LG_RED);
      }
    },
  },
];
export const costumeById = (id: string | undefined): CostumeDef | undefined => (id ? COSTUMES.find((d) => d.id === id) : undefined);
