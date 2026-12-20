import { describe, expect, it } from 'vitest';
import { newRun } from '../../src/core/ascend';
import {
  addSouls, buyGen, buyPath, buyUpgrade, choosePact, genCost, genMax, pactReady, pathCost, sps, stonePct, strikePower, upCost, upgradeUnlocked,
} from '../../src/core/economy';
import { modsOf, pathRank } from '../../src/core/mods';
import type { Run } from '../../src/core/types';
import { B } from '../../src/data/balance';
import { GEN, PACTS, PATH, UPGRADE } from '../../src/data/economy';

let seed = 1000;
/** a fresh first universe (each with its own seed, so nothing cached from another test can leak in) */
const fresh = (souls = 0, echo: Record<string, number> = {}): Run => {
  const run = newRun({ seed: seed++, universe: 1, diff: 4, echo, achN: 0, hostId: 'me', name: 'T', look: 0 });
  run.souls = souls;
  return run;
};

describe('auto-breakers', () => {
  it('cost grows by the same factor for every one owned, and buying several costs their sum', () => {
    const run = fresh(1e9);
    const one = genCost(run, 'imp', 1);
    expect(one).toBeCloseTo(GEN.imp!.cost, 6);
    let sum = 0;
    const probe = fresh(1e9);
    for (let i = 0; i < 5; i++) {
      sum += genCost(probe, 'imp', 1);
      expect(buyGen(probe, 'imp', 1)).toBe(true);
    }
    expect(genCost(run, 'imp', 5)).toBeCloseTo(sum, 3);
    expect(genCost(probe, 'imp', 1)).toBeCloseTo(GEN.imp!.cost * Math.pow(B.gen.grow, 5), 3);
    expect(genCost(run, 'nope', 1)).toBe(Infinity);
  });

  it('buyGen takes exactly the price and refuses what it cannot afford', () => {
    const run = fresh(100);
    expect(buyGen(run, 'sprite', 1)).toBe(true);
    expect(run.souls).toBeCloseTo(100 - GEN.sprite!.cost, 9);
    expect(run.gens.sprite).toBe(1);
    expect(buyGen(run, 'imp', 1)).toBe(false);
    expect(run.gens.imp).toBeUndefined();
    expect(buyGen(run, 'sprite', 0)).toBe(false);
  });

  it('genMax is the most the souls on hand can buy, and n = -1 buys exactly that many', () => {
    for (const souls of [0, 14, 15, 1000, 123456, 9.9e9]) {
      const run = fresh(souls);
      buyGen(run, 'sprite', 0);
      const n = genMax(run, 'sprite');
      if (n > 0) expect(genCost(run, 'sprite', n)).toBeLessThanOrEqual(souls * (1 + 1e-12));
      expect(genCost(run, 'sprite', n + 1)).toBeGreaterThan(souls);
      if (n > 0) {
        expect(buyGen(run, 'sprite', -1)).toBe(true);
        expect(run.gens.sprite).toBe(n);
      }
    }
  });

  it('souls a second add up every generator', () => {
    const run = fresh(0);
    expect(sps(run)).toBe(0);
    run.gens = { sprite: 10, imp: 3 };
    expect(sps(run)).toBeCloseTo(10 * GEN.sprite!.sps + 3 * GEN.imp!.sps, 9);
  });
});

describe('upgrades', () => {
  it('unlock on their requirement and are bought once', () => {
    const run = fresh(1e6);
    const u = UPGRADE.sprite_0!;
    expect(upgradeUnlocked(run, u)).toBe(false);
    expect(buyUpgrade(run, 'sprite_0')).toBe(false);
    buyGen(run, 'sprite', 1);
    expect(upgradeUnlocked(run, u)).toBe(true);
    const before = run.souls;
    expect(buyUpgrade(run, 'sprite_0')).toBe(true);
    expect(run.souls).toBeCloseTo(before - upCost(run, u), 6);
    expect(buyUpgrade(run, 'sprite_0')).toBe(false);
    expect(run.ups).toEqual(['sprite_0']);
  });

  it('a tier upgrade doubles its generator', () => {
    const run = fresh(1e6);
    buyGen(run, 'sprite', 10);
    const a = sps(run);
    buyUpgrade(run, 'sprite_0');
    expect(sps(run)).toBeCloseTo(a * 2, 9);
  });

  it('strike upgrades need souls earned and multiply strikes', () => {
    const run = fresh(1e6);
    const p = run.players.me!;
    expect(buyUpgrade(run, 'strike_0')).toBe(false);
    addSouls(run, 50, false);
    const a = strikePower(run, p);
    expect(buyUpgrade(run, 'strike_0')).toBe(true);
    expect(strikePower(run, p)).toBeCloseTo(a * 2, 9);
  });

  it('chained upgrades need the one before', () => {
    const run = fresh(1e12);
    addSouls(run, 1e6, false);
    expect(buyUpgrade(run, 'reap_1')).toBe(false);
    expect(buyUpgrade(run, 'reap_0')).toBe(true);
    expect(buyUpgrade(run, 'reap_1')).toBe(true);
  });

  it('Echo discounts make the shop cheaper', () => {
    const run = fresh(0, { memory: 1, legion: 1, crew: 1, kin: 1, cheap: 2 });
    expect(genCost(run, 'sprite', 1)).toBeCloseTo(GEN.sprite!.cost * 0.94 * 0.94 * Math.pow(B.gen.grow, run.gens.sprite ?? 0), 6);
  });
});

describe('Paths', () => {
  it('every Path shares one price ladder: each rank owned, in any of them, makes the next dearer', () => {
    const run = fresh(1e30);
    const m0 = pathCost(run, 'might');
    const l0 = pathCost(run, 'legion');
    expect(m0).toBe(B.path.cost0);
    expect(l0).toBe(B.path.cost0);
    expect(buyPath(run, 'might')).toBe(true);
    expect(pathRank(run, 'might')).toBe(1);
    expect(run.ups).toContain('@might');
    expect(pathCost(run, 'might')).toBeCloseTo(B.path.cost0 * B.path.grow, 6);
    // one ladder: a first rank of another Path costs what a second rank of this one would
    expect(pathCost(run, 'legion')).toBeCloseTo(B.path.cost0 * B.path.grow, 6);
    expect(pathCost(run, 'craft')).toBeCloseTo(B.path.cost0 * B.path.grow, 6);
  });

  it('the same number of ranks costs the same in any mix and order of Paths', () => {
    const spend = (order: string[]): number => {
      const run = fresh(1e12);
      for (const id of order) expect(buyPath(run, id)).toBe(true);
      return 1e12 - run.souls;
    };
    const a = spend(['might', 'might', 'legion']);
    expect(spend(['legion', 'might', 'might'])).toBeCloseTo(a, 0);
    expect(spend(['craft', 'legion', 'might'])).toBeCloseTo(a, 0);
    expect(a).toBeCloseTo(B.path.cost0 * (1 + B.path.grow + B.path.grow ** 2), 0);
  });

  it('stops at the last rank and refuses what it cannot afford', () => {
    const run = fresh(1e300);
    let n = 0;
    while (buyPath(run, 'legion')) n++;
    expect(n).toBe(PATH.legion!.ranks.length);
    const poor = fresh(10);
    expect(buyPath(poor, 'might')).toBe(false);
    expect(buyPath(poor, 'nope')).toBe(false);
  });

  it('each Path does what it says', () => {
    const run = fresh(1e30);
    run.gens = { sprite: 10 };
    const p = run.players.me!;
    const s0 = sps(run);
    const k0 = strikePower(run, p);
    buyPath(run, 'legion');
    expect(sps(run)).toBeCloseTo(s0 * B.path.legion.gen, 6);
    const run2 = fresh(1e30);
    const d0 = modsOf(run2).dmg;
    buyPath(run2, 'might');
    expect(modsOf(run2).dmg).toBeCloseTo(d0 * B.path.might.dmg, 9);
    expect(strikePower(run2, run2.players.me!)).toBeGreaterThan(k0 * B.path.might.strike * 0.999);
    const run3 = fresh(1e30);
    buyPath(run3, 'craft');
    expect(modsOf(run3).luck).toBe(B.path.craft.luck);
  });
});

describe('Pacts', () => {
  it('open at their earned mark, take only their own options, and come in order', () => {
    const run = fresh(0);
    expect(pactReady(run)).toBe(-1);
    expect(choosePact(run, 'idle')).toBe(false);
    addSouls(run, PACTS[0]!.at, false);
    expect(pactReady(run)).toBe(0);
    expect(choosePact(run, 'berserk')).toBe(false);
    expect(choosePact(run, 'idle')).toBe(true);
    expect(run.pacts).toEqual(['idle']);
    expect(pactReady(run)).toBe(-1);
    addSouls(run, PACTS[1]!.at, false);
    expect(pactReady(run)).toBe(1);
    expect(choosePact(run, 'engine')).toBe(true);
    expect(run.pacts).toEqual(['idle', 'engine']);
  });

  it('a pact changes the numbers', () => {
    const run = fresh(0);
    run.gens = { imp: 4 };
    const a = sps(run);
    addSouls(run, PACTS[0]!.at, false);
    choosePact(run, 'idle');
    expect(sps(run)).toBeCloseTo(a * 2, 6);
  });
});

describe('the Soulstone', () => {
  it('only souls from the stone wear it down, and it shatters at its health', () => {
    const run = fresh(0);
    addSouls(run, 1e6, false);
    expect(run.stone).toBe(0);
    addSouls(run, 1e6, true);
    expect(run.stone).toBe(1e6);
    expect(run.clean).toBe(0);
    expect(stonePct(run)).toBeGreaterThan(0);
    expect(stonePct(run)).toBeLessThan(1);
    addSouls(run, B.stone.hp, true);
    expect(run.clean).toBe(1);
    expect(run.hunt).toBe(1);
    expect(stonePct(run)).toBe(1);
  });

  it('ignores nonsense amounts', () => {
    const run = fresh(0);
    addSouls(run, NaN, true);
    addSouls(run, -5, true);
    expect(run.souls).toBe(0);
    expect(run.stone).toBe(0);
  });
});
