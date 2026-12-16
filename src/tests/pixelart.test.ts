import { describe, expect, it } from 'vitest';
import { FACINGS, TILE_NAMES, WALK_FRAMES } from '../config/assets';
import { ITEMS } from '../config/items';
import { LOOKS, drawChar, lookWithOutfit, tilePx } from '../core/PixelArt';

const filled = (d: (string | null)[]): number => d.filter(Boolean).length;

describe('도트 캐릭터', () => {
  it('모든 캐릭터가 4방향 x 3프레임 모두 16x24 안에 그려진다', () => {
    for (const look of Object.values(LOOKS)) {
      for (const f of FACINGS) for (let n = 0; n < WALK_FRAMES; n++) {
        const px = drawChar(look, f, n);
        expect(px.w).toBe(16);
        expect(px.h).toBe(24);
        expect(filled(px.d)).toBeGreaterThan(100);
      }
    }
  });
  it('오른쪽은 왼쪽의 좌우반전이다', () => {
    const l = drawChar(LOOKS.playerM, 'left', 1);
    const r = drawChar(LOOKS.playerM, 'right', 1);
    for (let y = 0; y < 24; y++) for (let x = 0; x < 16; x++) expect(r.get(15 - x, y)).toBe(l.get(x, y));
  });
  it('걷기 프레임은 서 있는 프레임과 다르다', () => {
    const a = drawChar(LOOKS.playerF, 'down', 0).d.join();
    expect(drawChar(LOOKS.playerF, 'down', 1).d.join()).not.toBe(a);
    expect(drawChar(LOOKS.playerF, 'down', 2).d.join()).not.toBe(a);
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
