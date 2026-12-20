// Seeded random numbers. Rules code (src/core, src/sim) never calls Math.random(): every run has a seed, and each
// system draws from its own named stream so adding a draw in one system never shifts another (calls, waves, treats).

/** sfc32: small, fast, good enough for games. State is four 32-bit words, so it saves as plain JSON. */
export class Rng {
  s: [number, number, number, number];
  constructor(seed: number | [number, number, number, number]) {
    if (Array.isArray(seed)) this.s = [...seed] as [number, number, number, number];
    else {
      const a = hash32(seed >>> 0);
      this.s = [a, hash32(a ^ 0x9e3779b9), hash32(a ^ 0x85ebca6b), hash32(a ^ 0xc2b2ae35)];
      for (let i = 0; i < 12; i++) this.next();
    }
  }
  /** 0 <= n < 1 */
  next(): number {
    let [a, b, c, d] = this.s;
    a >>>= 0; b >>>= 0; c >>>= 0; d >>>= 0;
    const t = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    c = (c + t) | 0;
    this.s = [a, b, c, d];
    return (t >>> 0) / 4294967296;
  }
  /** integer in [0, n) */
  int(n: number): number {
    return Math.floor(this.next() * n);
  }
  range(lo: number, hi: number): number {
    return lo + (hi - lo) * this.next();
  }
  pick<T>(list: readonly T[]): T {
    return list[this.int(list.length)]!;
  }
  chance(p: number): boolean {
    return this.next() < p;
  }
  /** index chosen with the given weights */
  weighted(weights: readonly number[]): number {
    let total = 0;
    for (const w of weights) total += Math.max(0, w);
    let r = this.next() * total;
    for (let i = 0; i < weights.length; i++) {
      r -= Math.max(0, weights[i]!);
      if (r < 0) return i;
    }
    return weights.length - 1;
  }
  shuffle<T>(list: T[]): T[] {
    for (let i = list.length - 1; i > 0; i--) {
      const j = this.int(i + 1);
      [list[i], list[j]] = [list[j]!, list[i]!];
    }
    return list;
  }
  state(): [number, number, number, number] {
    return [...this.s] as [number, number, number, number];
  }
}

export function hash32(x: number): number {
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  return (x ^ (x >>> 16)) >>> 0;
}

/** a stable 32-bit hash of a string (for stream names and seeds) */
export function hashStr(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return hash32(h >>> 0);
}

/** A set of named streams that all derive from one seed and save as JSON. */
export class Streams {
  seed: number;
  map: Record<string, Rng> = {};
  constructor(seed: number, saved?: Record<string, [number, number, number, number]>) {
    this.seed = seed >>> 0;
    if (saved) for (const [k, v] of Object.entries(saved)) this.map[k] = new Rng(v);
  }
  get(name: string): Rng {
    return (this.map[name] ??= new Rng(hash32(this.seed ^ hashStr(name))));
  }
  save(): Record<string, [number, number, number, number]> {
    const out: Record<string, [number, number, number, number]> = {};
    for (const [k, v] of Object.entries(this.map)) out[k] = v.state();
    return out;
  }
}

/** draw from one of a run's named streams and save where it got to (run.rng is plain JSON) */
export function withRng<T>(run: { seed: number; rng: Record<string, [number, number, number, number]> }, name: string, fn: (r: Rng) => T): T {
  const r = new Rng(run.rng[name] ?? hash32((run.seed ^ hashStr(name)) >>> 0));
  const out = fn(r);
  run.rng[name] = r.state();
  return out;
}
