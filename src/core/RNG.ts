/** 시드 기반 난수 (mulberry32). 테스트에서 재현 가능하게 한다. */
export class RNG {
  private s: number;
  constructor(seed = Date.now() >>> 0) { this.s = seed >>> 0; }

  next(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** 가중치 기반 선택 */
  pickWeighted<T>(items: readonly T[], weight: (t: T) => number): T {
    const total = items.reduce((a, i) => a + weight(i), 0);
    let r = this.next() * total;
    for (const i of items) { r -= weight(i); if (r < 0) return i; }
    return items[items.length - 1];
  }
}
