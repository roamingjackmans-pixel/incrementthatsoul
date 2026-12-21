// Sleeping through the night: the time skipped passes for everything that waits (souls, cooldowns, regrowth, dens).
import { describe, expect, it } from 'vitest';
import { newRun } from '../../src/core/ascend';
import { econOf } from '../../src/core/camp';
import { sps } from '../../src/core/economy';
import { step } from '../../src/core/sim';
import type { Fx, Run } from '../../src/core/types';
import { clock, isNight, key } from '../../src/core/world';
import { B } from '../../src/data/balance';

const DT = 1 / 60;
const world = (): Run => {
  const run = newRun({ seed: 5150, universe: 1, diff: 4, echo: {}, achN: 0, hostId: 'me', name: 'Me', look: 0 });
  step(run, {}, [], DT);
  return run;
};

describe('sleeping', () => {
  it('skips to morning, and the night passes for souls, cooldowns, the hunt and everything that regrows', () => {
    const run = world();
    const p = run.players.me!;
    p.x += 30;
    const bx = Math.floor(p.x) + 1;
    const by = Math.floor(p.y);
    run.world.pieces[key(bx, by)] = { id: 'bed', hp: 100, o: 'me' };
    run.world.pieces[key(bx + 2, by + 2)] = { id: 'planter', hp: 60, o: 'me', d: run.t };
    econOf(run, 'me').gens.sprite = 40;
    run.enemies = [];
    // 0.7 of the way through the day: night
    run.dayOff = 0.7 * B.day.len - run.t;
    expect(isNight(run.t, run.dayOff)).toBe(true);
    p.scd = 500;
    p.pcd = 30;
    run.world.gone[key(bx + 5, by)] = run.t;
    run.flags.den_test = run.t;
    const hunt = run.hunt;
    const souls = econOf(run, 'me').souls;
    const stone = econOf(run, 'me').stone;
    const rate = sps(run);
    const fx: Fx[] = step(run, {}, [['me', { t: 'use', x: bx, y: by }]], DT);
    const skip = (1.02 - 0.7) * B.day.len;
    expect(isNight(run.t, run.dayOff)).toBe(false);
    expect(clock(run.t, run.dayOff)).toBeCloseTo(0.02, 2);
    // the night's souls, from the auto-breakers, and they wear the stone too
    const got = econOf(run, 'me').souls - souls;
    expect(got).toBeGreaterThan(rate * skip * 0.95);
    expect(got).toBeLessThan(rate * skip * 1.1);
    expect(econOf(run, 'me').stone - stone).toBeGreaterThan(rate * skip * 0.95);
    expect(fx.some((f) => f.t === 'souls' && f.feed === 'me' && f.n > rate * skip * 0.9)).toBe(true);
    // cooldowns ran down
    expect(p.scd).toBeCloseTo(500 - skip, 0);
    expect(p.pcd).toBe(0);
    // the hunt moved on by the time slept, and things that wait are that much nearer
    expect(run.hunt).toBeGreaterThan(hunt);
    expect(run.world.gone[key(bx + 5, by)]).toBeLessThan(run.t - skip + 1);
    expect(run.flags.den_test).toBeLessThan(run.t - skip + 1);
    expect(run.world.pieces[key(bx + 2, by + 2)]!.d as number).toBeLessThan(run.t - skip + 1);
  });

  it('never brings Mister Hush while you sleep', () => {
    const run = world();
    const p = run.players.me!;
    p.x += 30;
    const bx = Math.floor(p.x) + 1;
    const by = Math.floor(p.y);
    run.world.pieces[key(bx, by)] = { id: 'bed', hp: 100, o: 'me' };
    run.enemies = [];
    run.dayOff = 0.65 * B.day.len - run.t;
    run.hunt = 0.99;
    step(run, {}, [['me', { t: 'use', x: bx, y: by }]], DT);
    expect(run.hunt).toBeLessThanOrEqual(B.sleep.huntMax + 1e-6);
    expect(run.hunt).toBeGreaterThanOrEqual(0.99);
  });
});
