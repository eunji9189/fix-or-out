import { describe, expect, it } from 'vitest';
import { FACINGS, TILE_NAMES, WALK_FRAMES } from '../config/assets';
import { ITEMS } from '../config/items';
import { CHAR_H, CHAR_W } from '../config/constants';
import { BASE_HAIRS, HAIRS } from '../core/HairArt';
import { LOOKS, drawChar, lookWithOutfit, playerLook, tilePx } from '../core/PixelArt';

const filled = (d: (string | null)[]): number => d.filter(Boolean).length;

describe('도트 캐릭터', () => {
  it('모든 캐릭터가 4방향 x 3프레임 모두 24x32 안에 그려진다', () => {
    for (const look of Object.values(LOOKS)) {
      for (const f of FACINGS) for (let n = 0; n < WALK_FRAMES; n++) {
        const px = drawChar(look, f, n);
        expect(px.w).toBe(CHAR_W);
        expect(px.h).toBe(CHAR_H);
        expect(filled(px.d)).toBeGreaterThan(250);
      }
    }
  });
  it('오른쪽은 왼쪽의 좌우반전이다', () => {
    const l = drawChar(LOOKS.playerM, 'left', 1);
    const r = drawChar(LOOKS.playerM, 'right', 1);
    for (let y = 0; y < CHAR_H; y++) for (let x = 0; x < CHAR_W; x++) expect(r.get(CHAR_W - 1 - x, y)).toBe(l.get(x, y));
  });
  it('걷기 프레임은 서 있는 프레임과 다르다', () => {
    const a = drawChar(LOOKS.playerF, 'down', 0).d.join();
    expect(drawChar(LOOKS.playerF, 'down', 1).d.join()).not.toBe(a);
    expect(drawChar(LOOKS.playerF, 'down', 2).d.join()).not.toBe(a);
  });
});

describe('헤어', () => {
  it('모든 머리가 4방향 모두 그려지고 서로 다르게 보인다', () => {
    const seen = new Set<string>();
    for (const id of Object.keys(HAIRS)) {
      const look = { ...LOOKS.playerF, hairId: id };
      for (const f of FACINGS) expect(filled(drawChar(look, f, 0).d), `${id} ${f}`).toBeGreaterThan(250);
      seen.add(drawChar(look, 'down', 0).d.join());
    }
    expect(seen.size).toBe(Object.keys(HAIRS).length);
  });
  it('격자 한 줄은 24칸을 넘지 않는다', () => {
    for (const h of Object.values(HAIRS)) for (const g of [h.back, h.front, h.sym, h.backSym, h.acc]) for (const row of g ?? []) expect(row.length, h.id).toBeLessThanOrEqual(CHAR_W);
  });
  it('기본 머리는 성별마다 3개이고, 성별에 안 맞거나 없는 머리는 성별 기본값으로 돌아간다', () => {
    expect(BASE_HAIRS.M).toHaveLength(3);
    expect(BASE_HAIRS.F).toHaveLength(3);
    expect(playerLook('M', BASE_HAIRS.M[2]).hairId).toBe(BASE_HAIRS.M[2]);
    expect(playerLook('M', BASE_HAIRS.F[1]).hairId).toBe(LOOKS.playerM.hairId);
    expect(playerLook('F', '').hairId).toBe(LOOKS.playerF.hairId);
  });
});

describe('코스튬 외형', () => {
  it('모든 상점 아이템이 외형을 바꾼다', () => {
    for (const it of ITEMS) {
      const look = lookWithOutfit(LOOKS.playerM, [it]);
      expect(drawChar(look, 'down', 0).d.join(), it.id).not.toBe(drawChar(LOOKS.playerM, 'down', 0).d.join());
    }
  });
  it('원래 외형 객체는 바뀌지 않는다', () => {
    const before = JSON.stringify(LOOKS.playerF);
    lookWithOutfit(LOOKS.playerF, ITEMS);
    expect(JSON.stringify(LOOKS.playerF)).toBe(before);
  });
});

describe('도트 타일', () => {
  it('모든 타일이 그려진다', () => {
    for (const n of TILE_NAMES) expect(filled(tilePx(n).d), n).toBeGreaterThan(40);
  });
});
