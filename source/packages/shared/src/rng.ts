/** Seeded deterministic RNG (sfc32). The ONLY randomness source allowed in sim-core (R-determinism). */
export class Rng {
  private a: number; private b: number; private c: number; private d: number;
  constructor(seed: number) {
    // splitmix32 to expand the seed
    let s = seed >>> 0;
    const next = () => {
      s = (s + 0x9e3779b9) >>> 0;
      let z = s;
      z = Math.imul(z ^ (z >>> 16), 0x85ebca6b) >>> 0;
      z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35) >>> 0;
      return (z ^ (z >>> 16)) >>> 0;
    };
    this.a = next(); this.b = next(); this.c = next(); this.d = next();
    for (let i = 0; i < 12; i++) this.u32();
  }
  u32(): number {
    this.a >>>= 0; this.b >>>= 0; this.c >>>= 0; this.d >>>= 0;
    const t = (((this.a + this.b) | 0) + this.d) | 0;
    this.d = (this.d + 1) | 0;
    this.a = this.b ^ (this.b >>> 9);
    this.b = (this.c + (this.c << 3)) | 0;
    this.c = (this.c << 21) | (this.c >>> 11);
    this.c = (this.c + t) | 0;
    return t >>> 0;
  }
  /** float in [0,1) */
  next(): number { return this.u32() / 4294967296; }
  range(min: number, max: number): number { return min + this.next() * (max - min); }
  int(maxExclusive: number): number { return Math.floor(this.next() * maxExclusive); }
  /** snapshot/restore for persistence */
  getState(): [number, number, number, number] { return [this.a, this.b, this.c, this.d]; }
  setState(s: [number, number, number, number]): void { [this.a, this.b, this.c, this.d] = s; }
}
