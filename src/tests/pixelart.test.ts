import { describe, expect, it } from 'vitest';
import { FACINGS, TILE_NAMES, WALK_FRAMES } from '../config/assets';
import { ITEMS } from '../config/items';
import { CHAR_H, CHAR_W } from '../config/constants';
import { BASE_HAIRS, HAIRS, coveredHairId } from '../core/HairArt';
import { COSTUMES } from '../core/CostumeArt';
import { GACHA_SPECIAL_IDS } from '../config/gacha';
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

describe('뽑기 코스튬', () => {
  const key = (look: Parameters<typeof drawChar>[0], f: Parameters<typeof drawChar>[1] = 'down', fr = 0) => drawChar(look, f, fr).d.join();
  it('뽑기 전용 아이템마다 코스튬 그림과 남녀 전용 머리가 있다', () => {
    expect(COSTUMES.map((d) => d.id).sort()).toEqual([...GACHA_SPECIAL_IDS].sort());
    for (const d of COSTUMES) {
      expect(HAIRS[d.hair.M], d.id).toBeDefined();
      expect(HAIRS[d.hair.F], d.id).toBeDefined();
      const it = ITEMS.find((x) => x.id === d.id)!;
      expect(lookWithOutfit(LOOKS.playerM, [it]).costume).toBe(d.id);
    }
  });
  it('모든 코스튬이 4방향 x 3프레임 모두 24x32 안에 그려진다', () => {
    for (const d of COSTUMES) for (const base of [LOOKS.playerM, LOOKS.playerF]) for (const own of [false, true]) {
      const look = { ...base, costume: d.id, ownHair: own };
      for (const f of FACINGS) for (let fr = 0; fr < WALK_FRAMES; fr++) {
        const px = drawChar(look, f, fr);
        expect(px.w).toBe(CHAR_W); expect(px.h).toBe(CHAR_H);
        expect(filled(px.d), `${d.id} ${f} ${fr}`).toBeGreaterThan(200);
      }
    }
  });
  it('전용 머리와 내 머리를 고를 수 있다', () => {
    for (const d of COSTUMES) {
      const look = { ...LOOKS.playerF, costume: d.id };
      expect(key({ ...look, ownHair: true }), d.id).not.toBe(key({ ...look, ownHair: false }));
    }
  });
  it('아이돌은 남자 하늘색, 여자 핑크로 옷이 다르다', () => {
    const same = { ...LOOKS.playerM, hairId: BASE_HAIRS.M[0], costume: 'gacha_idol', ownHair: true };
    expect(key({ ...same, gender: 'M' })).not.toBe(key({ ...same, gender: 'F' }));
  });
  it('후드는 내 머리의 장식과 긴 뒷머리를, 모자는 장식만 숨긴다', () => {
    const id = BASE_HAIRS.F[0];
    expect(HAIRS[id].acc).toBeDefined();
    const hood = HAIRS[coveredHairId(id, 'hood')], hat = HAIRS[coveredHairId(id, 'hat')];
    expect(hood.acc).toBeUndefined(); expect(hood.back).toBeUndefined(); expect(hood.front).toEqual(HAIRS[id].front);
    expect(hat.acc).toBeUndefined(); expect(hat.back).toEqual(HAIRS[id].back);
  });
});

describe('도트 타일', () => {
  it('모든 타일이 그려진다', () => {
    for (const n of TILE_NAMES) expect(filled(tilePx(n).d), n).toBeGreaterThan(40);
  });
});
