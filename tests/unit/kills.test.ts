// What a kill is worth (seconds of income), Blood Tithe, gear a boss drops (never far above you) and the map's fog.
import { describe, expect, it } from 'vitest';
import { newRun } from '../../src/core/ascend';
import { econOf } from '../../src/core/camp';
import { rollItem } from '../../src/core/craft';
import { itemLevel, playerLevel } from '../../src/core/level';
import { playerStats } from '../../src/core/mods';
import { hitEnemy, killReward, spawnEnemy, step } from '../../src/core/sim';
import type { Fx, Run } from '../../src/core/types';
import { B } from '../../src/data/balance';
import { BIOMES } from '../../src/data/biomes';
import { FOG_N, decodeFog, encodeFog, revealCells } from '../../src/ui/fog';

const DT = 1 / 60;
const world = (seed = 909): Run => {
  const run = newRun({ seed, universe: 1, diff: 4, echo: {}, achN: 0, hostId: 'me', name: 'Me', look: 0 });
  step(run, {}, [], DT);
  return run;
};
/** pretend the camp's auto-breakers earn `n` souls a second */
const income = (run: Run, n: number): void => {
  for (const k in run.flags) if (k.startsWith('inc_')) run.flags[k] = n;
};
const killIt = (run: Run, k: string, lvl: number, el = ''): { souls: number; fx: Fx[] } => {
  const p = run.players.me!;
  const e = spawnEnemy(run, k, p.x + 3, p.y, lvl, { el })!;
  const ec = econOf(run, 'me');
  const before = ec.souls;
  const fx: Fx[] = [];
  e.hp = 1;
  hitEnemy(run, e, p, playerStats(run, p), 1e9, fx, { crit: -1e6 });
  return { souls: ec.souls - before, fx };
};

describe('souls from kills', () => {
  it('an ordinary creature is worth about five seconds of income', () => {
    const run = world();
    const p = run.players.me!;
    const e = spawnEnemy(run, 'slime', p.x + 3, p.y, 0)!;
    income(run, 100);
    const at100 = killReward(run, e, p);
    expect(at100).toBeGreaterThan(400);
    expect(at100).toBeLessThan(700);
    income(run, 1000);
    const at1000 = killReward(run, e, p);
    expect(at1000).toBeGreaterThan(4000);
    expect(at1000).toBeLessThan(7000);
  });

  it('tougher kinds, elites, mini-bosses and bosses give more', () => {
    const run = world();
    const p = run.players.me!;
    income(run, 100);
    const at = (k: string, el = ''): number => killReward(run, spawnEnemy(run, k, p.x + 3, p.y, 0, { el })!, p);
    const slime = at('slime');
    expect(at('boar')).toBeGreaterThan(slime);
    expect(at('slime', 'cursed')).toBeGreaterThan(slime * 3);
    expect(at('briarsow')).toBeGreaterThan(slime * 8);
    expect(at(BIOMES[0]!.boss)).toBeGreaterThan(slime * 30);
  });

  it('a kill pays what killReward says and does not wear the Soulstone down', () => {
    const run = world();
    income(run, 100);
    const ec = econOf(run, 'me');
    const stone = ec.stone;
    const { souls, fx } = killIt(run, 'slime', 0);
    expect(souls).toBeGreaterThan(400);
    expect(ec.stone).toBe(stone);
    expect(fx.some((f) => f.t === 'souls' && f.n === souls)).toBe(true);
  });

  it('Blood Tithe triples kills, and their souls crack the Soulstone', () => {
    const plain = world();
    income(plain, 100);
    const a = killIt(plain, 'slime', 0).souls;
    const run = world();
    // the same camp, its auto-breakers a quarter slower under the Tithe
    income(run, 75);
    const ec = econOf(run, 'me');
    ec.pacts.push('tithe');
    const stone = ec.stone;
    const b = killIt(run, 'slime', 0).souls;
    // its slower auto-breakers do not make a kill worth less
    expect(b / a).toBeGreaterThan(2.8);
    expect(b / a).toBeLessThan(3.2);
    expect(ec.stone - stone).toBeCloseTo(b, 3);
  });
});

describe('gear from a boss', () => {
  it('is never more than two levels above the one who killed it', () => {
    for (const tier of [0, 2]) {
      const run = world(1000 + tier);
      const p = run.players.me!;
      p.bar[0] = { k: 'item', it: { ...rollItem(run, `sword${tier}`, 0), q: 1 } };
      p.hand = 0;
      for (const s of ['helm', 'chest', 'legs'] as const) p.eq[s] = { ...rollItem(run, `${s}${tier}`, 0), q: 1 };
      const lvl = playerLevel(run, p);
      const bag = p.bag.length;
      killIt(run, BIOMES[3]!.boss, 3);
      expect(p.bag.length).toBe(bag + 1);
      const it = p.bag[p.bag.length - 1]!;
      expect(itemLevel(it)).toBeLessThanOrEqual(lvl + B.level.dropOver);
      expect(it.a.length).toBeLessThanOrEqual(8);
    }
  });

  it('is the next land’s gear when you are ready for it', () => {
    const run = world(1003);
    const p = run.players.me!;
    p.bar[0] = { k: 'item', it: { ...rollItem(run, 'sword1', 0), q: 7 } };
    p.hand = 0;
    for (const s of ['helm', 'chest', 'legs'] as const) p.eq[s] = { ...rollItem(run, `${s}1`, 0), q: 7 };
    killIt(run, BIOMES[0]!.boss, 0);
    const it = p.bag[p.bag.length - 1]!;
    expect(it.b.endsWith('1')).toBe(true);
    expect(it.q).toBeGreaterThanOrEqual(2);
  });
});

describe('the map’s fog', () => {
  it('clears around where you stand and comes back the same from the save', () => {
    const seen = new Uint8Array(FOG_N * FOG_N);
    expect(revealCells(seen, 1024, 1024, B.world.sight)).toBe(true);
    expect(revealCells(seen, 1024, 1024, B.world.sight)).toBe(false);
    const n = seen.reduce((a, b) => a + b, 0);
    // a circle of about sight tiles: cells are 8 tiles a side
    expect(n).toBeGreaterThan(Math.PI * (B.world.sight / 8) ** 2 * 0.8);
    expect(n).toBeLessThan(Math.PI * (B.world.sight / 8 + 1.5) ** 2);
    expect(seen[Math.floor(1024 / 8) * FOG_N + Math.floor(1024 / 8)]).toBe(1);
    expect(seen[0]).toBe(0);
    revealCells(seen, 3, 3, 30);
    const s = encodeFog(seen);
    expect(s.length).toBeLessThan(600);
    expect(decodeFog(s)).toEqual(seen);
    expect(decodeFog(undefined).every((v) => v === 0)).toBe(true);
  });
});
