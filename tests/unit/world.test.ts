import { describe, expect, it } from 'vitest';
import { BIOMES } from '../../src/data/biomes';
import { B } from '../../src/data/balance';
import { C, NODE, O, W, biomeAt, blocked, fixedPois, genAt, isLand, newWorld, objAt, poiByKey, poisNear } from '../../src/core/world';
import { SPAWN } from '../../src/core/sim';

/** a spread of sample points across the whole world */
const points = (n: number): [number, number][] => Array.from({ length: n }, (_, i) => [Math.floor(((i * 7919) % 1999) + 24), Math.floor(((i * 104729) % 1999) + 24)]);

describe('the world', () => {
  it('is the same for the same seed', () => {
    const a = points(400).map(([x, y]) => genAt(11, x, y));
    const b = points(400).map(([x, y]) => genAt(11, x, y));
    expect(a).toEqual(b);
    // and different for another seed (asked after, so the chunk cache has to be rebuilt)
    const c = points(400).map(([x, y]) => genAt(12, x, y));
    expect(c).not.toEqual(a);
    expect(points(400).map(([x, y]) => genAt(11, x, y))).toEqual(a);
  });

  it('has six lands in rings around the Soulstone, then the void', () => {
    for (const seed of [1, 2, 3]) {
      expect(biomeAt(seed, C, C)).toBe(0);
      expect(genAt(seed, -1, 5).b).toBe(6);
      expect(genAt(seed, W, 5).b).toBe(6);
      const seen = new Set<number>();
      for (let r = 0; r < 1010; r += 10) seen.add(biomeAt(seed, C + r, C));
      for (let b = 0; b < 6; b++) expect(seen.has(b)).toBe(true);
    }
  });

  it('keeps a clear, walkable patch around the Soulstone and the spawn point', () => {
    for (const seed of [1, 99, 123456]) {
      const w = newWorld(seed);
      for (let y = C - 8; y <= C + 8; y++)
        for (let x = C - 8; x <= C + 8; x++) {
          if (Math.hypot(x - C, y - C) > 8.5) continue;
          expect(isLand(seed, x, y), `${seed} ${x},${y}`).toBe(true);
          expect(objAt(w, x, y, 0), `${seed} ${x},${y}`).toBe(O.none);
          expect(blocked(w, x, y, 0), `${seed} ${x},${y}`).toBe(false);
        }
      expect(blocked(w, Math.floor(SPAWN[0]), Math.floor(SPAWN[1]), 0)).toBe(false);
      // no water near the stone, and no wild spawns inside the sanctuary (it is wider than the clearing)
      expect(B.world.sanctuary).toBeGreaterThan(8);
    }
  });

  it('places a lair, a shrine and a village in each of the six lands, on dry ground', () => {
    for (const seed of [1, 7, 2024, 987654]) {
      const fixed = fixedPois(seed);
      for (let b = 0; b < 6; b++) {
        for (const kind of ['lair', 'shrine'] as const) {
          const poi = fixed.find((p) => p.key === `${kind}${b}`);
          expect(poi, `${seed} ${kind}${b}`).toBeDefined();
          expect(poi!.t).toBe(kind);
          expect(poi!.b).toBe(b);
          expect(isLand(seed, poi!.x, poi!.y), `${seed} ${kind}${b} on land`).toBe(true);
          expect(biomeAt(seed, poi!.x, poi!.y)).toBeLessThan(6);
          expect(poiByKey(seed, poi!.key)).toEqual(poi);
          expect(poisNear(seed, poi!.x, poi!.y, 1).some((p) => p.key === poi!.key)).toBe(true);
        }
        expect(fixed.some((p) => p.t === 'village' && p.b === b)).toBe(true);
      }
      // what stands on them: the boss altar and the shrine itself
      const w = newWorld(seed);
      const lair = fixed.find((p) => p.key === 'lair3')!;
      expect(objAt(w, lair.x, lair.y, 0)).toBe(O.altar);
      const shrine = fixed.find((p) => p.key === 'shrine2')!;
      expect(objAt(w, shrine.x, shrine.y, 0)).toBe(O.shrine);
      expect(BIOMES).toHaveLength(6);
    }
  });

  it('harvested nodes stop blocking and come back after the regrow time', () => {
    const seed = 5;
    const w = newWorld(seed);
    let found: [number, number] | null = null;
    for (let y = C - 80; y < C + 80 && !found; y++)
      for (let x = C - 80; x < C + 80 && !found; x++) if (objAt(w, x, y, 0) === O.tree) found = [x, y];
    expect(found).not.toBeNull();
    const [x, y] = found!;
    expect(NODE.has(O.tree)).toBe(true);
    expect(blocked(w, x, y, 0)).toBe(true);
    w.gone[String(y * W + x)] = 100;
    expect(objAt(w, x, y, 150)).toBe(O.none);
    expect(blocked(w, x, y, 150)).toBe(false);
    expect(objAt(w, x, y, 100 + B.world.regrow)).toBe(O.tree);
  });
});
