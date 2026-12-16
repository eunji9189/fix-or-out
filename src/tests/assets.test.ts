import { describe, expect, it } from 'vitest';
import { ICON_NAMES, TILE_NAMES, allAssetKeys } from '../config/assets';
import { computeZoom } from '../core/scale';

describe('assets.ts', () => {
  it('에셋 키가 중복되지 않는다', () => {
    const keys = allAssetKeys();
    expect(new Set(keys).size).toBe(keys.length);
  });
  it('타일/아이콘 이름이 중복되지 않는다', () => {
    expect(new Set(TILE_NAMES).size).toBe(TILE_NAMES.length);
    expect(new Set(ICON_NAMES).size).toBe(ICON_NAMES.length);
  });
});

describe('computeZoom', () => {
  it('2배 이상이면 정수배로 내림하고 1~8로 제한한다', () => {
    expect(computeZoom(1440, 810)).toBe(3);
    expect(computeZoom(1439, 810)).toBe(2);
    expect(computeZoom(3840, 2160)).toBe(8);
    expect(computeZoom(9999, 9999)).toBe(8);
    expect(computeZoom(300, 200)).toBe(1);
  });
  it('2배가 안 되는 창은 소수 배율로 꽉 채운다', () => {
    expect(computeZoom(855, 881)).toBe(1.78);
    expect(computeZoom(959, 600)).toBe(1.99);
  });
});
