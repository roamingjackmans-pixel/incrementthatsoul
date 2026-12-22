import { describe, expect, it } from 'vitest';
import { newRun } from '../../src/core/ascend';
import { craft, qualityCap, recipeCost, recipeSouls, reroll, rerollCost, rollItem, rollQuality, salvage, salvageAll, temper, temperCost } from '../../src/core/craft';
import { pieceCost } from '../../src/core/build';
import { buyPath, sps } from '../../src/core/economy';
import { landsOpen, priceCap } from '../../src/core/price';
import { step } from '../../src/core/sim';
import { BIOMES } from '../../src/data/biomes';
import { itemStats } from '../../src/core/mods';
import type { Fx, Run } from '../../src/core/types';
import { C, key } from '../../src/core/world';
import { B, tierSouls } from '../../src/data/balance';
import { BASE, QUALITY } from '../../src/data/items';
import { RECIPE } from '../../src/data/recipes';

let seed = 5000;
const fresh = (s = seed++): Run => newRun({ seed: s, universe: 1, diff: 4, echo: {}, achN: 0, hostId: 'me', name: 'T', look: 0 });
/** put a station next to the player */
const station = (run: Run, id: string, dx = 2): void => {
  const p = run.players.me!;
  run.world.pieces[key(Math.floor(p.x) + dx, Math.floor(p.y))] = { id, hp: 100 };
  run.world.rev++;
};
/** put materials in the player's backpack */
const stock = (run: Run, mats: Record<string, number>): void => {
  const p = run.players.me!;
  for (const m in mats) p.mats[m] = (p.mats[m] ?? 0) + mats[m]!;
};

describe('rolls', () => {
  it('are the same for the same universe seed, and differ between seeds', () => {
    const roll = (s: number): unknown[] => {
      const run = fresh(s);
      return Array.from({ length: 8 }, () => {
        const it = rollItem(run, 'sword3', 40);
        return [it.q, it.r, it.a];
      });
    };
    expect(roll(77)).toEqual(roll(77));
    expect(roll(77)).not.toEqual(roll(78));
  });

  it('the roll stream is saved in the universe, so a reloaded universe gives the same next roll', () => {
    const a = fresh(91);
    rollItem(a, 'ring2', 0);
    const saved = JSON.parse(JSON.stringify(a)) as Run;
    expect(rollItem(saved, 'ring2', 0)).toEqual({ ...rollItem(a, 'ring2', 0), uid: saved.nextId - 1 });
  });

  it('never goes above the quality cap, however lucky', () => {
    const run = fresh();
    expect(qualityCap(run)).toBe(3);
    for (let i = 0; i < 300; i++) expect(rollItem(run, 'helm1', 5000).q).toBeLessThanOrEqual(3);
    for (let r = 0; r < 1; r += 0.01) expect(rollQuality(run, 5000, r)).toBeLessThanOrEqual(3);
    // three ranks of the Path of Craft raise the cap by one
    run.souls = 1e30;
    for (let i = 0; i < 3; i++) buyPath(run, 'craft');
    expect(qualityCap(run)).toBe(4);
    expect(rollQuality(run, 5000, 0.999999)).toBe(4);
  });

  it('luck makes fine quality likelier', () => {
    const run = fresh();
    const mean = (luck: number): number => {
      let s = 0;
      for (let i = 0; i < 1000; i++) s += rollQuality(run, luck, (i + 0.5) / 1000);
      return s / 1000;
    };
    expect(mean(80)).toBeGreaterThan(mean(0));
  });

  it('stats land inside their range for the quality', () => {
    const run = fresh();
    for (let i = 0; i < 50; i++) {
      const it = rollItem(run, 'chest4', 30);
      const base = BASE.chest4!;
      const q = QUALITY[it.q]!;
      const st = itemStats(it);
      base.stats.forEach(([s, v], j) => {
        expect(st[j]![0]).toBe(s);
        expect(st[j]![1]).toBeGreaterThanOrEqual(v * q.mul * B.gear.rollLo - 1e-9);
        expect(st[j]![1]).toBeLessThanOrEqual(v * q.mul * B.gear.rollHi + 1e-9);
      });
      expect(it.a.length).toBe(q.aff);
    }
  });
});

describe('crafting', () => {
  it('needs the right station, then takes materials and souls and gives a rolled piece', () => {
    const run = fresh();
    const p = run.players.me!;
    const fx: Fx[] = [];
    const r = RECIPE.sword0!;
    stock(run, recipeCost(run, r));
    run.souls = 1000;
    expect(craft(run, p, 'sword0', 1, fx)).toBe(false);
    expect(fx.some((f) => f.t === 'toast')).toBe(true);
    station(run, 'bench');
    expect(craft(run, p, 'sword0', 1, fx)).toBe(true);
    expect(run.souls).toBe(1000 - recipeSouls(run, r));
    // everything outside the Soulstone shop and the Echo tree costs B.cost times what the recipe lists
    expect(recipeSouls(run, r)).toBe(Math.round(r.souls * B.cost.souls));
    for (const m in r.cost) expect(recipeCost(run, r)[m]).toBe(Math.ceil(r.cost[m]! * B.cost.mats));
    for (const m in r.cost) expect(p.mats[m] ?? 0).toBe(0);
    // a new weapon goes onto a free hand-bar slot
    expect(p.bag).toHaveLength(0);
    expect(p.bar.some((h) => h?.k === 'item' && h.it.b === 'sword0')).toBe(true);
  });

  it('refuses without the materials or souls', () => {
    const run = fresh();
    const p = run.players.me!;
    station(run, 'bench');
    run.souls = 1000;
    expect(craft(run, p, 'sword0', 1, [])).toBe(false);
    stock(run, RECIPE.sword0!.cost);
    expect(craft(run, p, 'sword0', 1, [])).toBe(false);
    stock(run, recipeCost(run, RECIPE.sword0!));
    run.souls = 1;
    expect(craft(run, p, 'sword0', 1, [])).toBe(false);
    expect(p.bag).toHaveLength(0);
    expect(p.bar.every((h) => h === null)).toBe(true);
  });

  it('salvage gives Soul Shards and some souls, and leaves locked pieces alone', () => {
    const run = fresh();
    const p = run.players.me!;
    const it = rollItem(run, 'sword4', 0);
    it.l = 2;
    p.bag.push(it);
    expect(salvage(run, p, it.uid)).toBe(true);
    expect(p.mats.shard).toBe(1 + Math.floor(4 / 2) + it.q + 2);
    expect(run.souls).toBe(Math.round(tierSouls(4) * 0.2 * (1 + it.q * 0.25)));
    const kept = rollItem(run, 'ring1', 0);
    kept.k = 1;
    const loose = rollItem(run, 'ring1', 0);
    p.bag.push(kept, loose);
    expect(salvage(run, p, kept.uid)).toBe(false);
    expect(salvageAll(run, p, 7)).toBe(1);
    expect(p.bag).toEqual([kept]);
  });

  it('tempering costs more each level, needs the Soul Anvil and stops at the most', () => {
    const run = fresh();
    const p = run.players.me!;
    const it = rollItem(run, 'sword2', 0);
    p.bag.push(it);
    const c0 = temperCost(run, it);
    expect(c0).toEqual({ souls: Math.round(tierSouls(2) * B.gear.temperCost * B.cost.souls), shards: Math.ceil((2 + 2) * B.cost.mats) });
    run.souls = 1e15;
    p.mats.shard = 1e6;
    expect(temper(run, p, it.uid, [])).toBe(false);
    station(run, 'anvil');
    expect(temper(run, p, it.uid, [])).toBe(true);
    expect(it.l).toBe(1);
    const c1 = temperCost(run, it);
    expect(c1.souls).toBe(Math.round(tierSouls(2) * B.gear.temperCost * B.cost.souls * 1.7));
    expect(c1.shards).toBe(Math.ceil((2 + 2 + 2) * B.cost.mats));
    while (temper(run, p, it.uid, []));
    expect(it.l).toBe(B.gear.temperMax);
  });

  it('a re-roll keeps the base and temper, costs souls and shards, and rolls from the seeded stream', () => {
    const run = fresh(321);
    const p = run.players.me!;
    station(run, 'anvil');
    const it = rollItem(run, 'charm3', 0);
    it.l = 3;
    p.bag.push(it);
    const cost = rerollCost(run, it);
    expect(cost).toEqual({ souls: Math.round(tierSouls(3) * B.gear.rerollCost * B.cost.souls), shards: Math.ceil((3 + 6) * B.cost.mats) });
    run.souls = cost.souls;
    p.mats.shard = cost.shards;
    expect(reroll(run, p, it.uid, [])).toBe(true);
    expect(run.souls).toBe(0);
    expect(p.mats.shard ?? 0).toBe(0);
    expect(it.b).toBe('charm3');
    expect(it.l).toBe(3);
    expect(reroll(run, p, it.uid, [])).toBe(false);
  });

  it('places stations near the player only (by hand needs none)', () => {
    const run = fresh();
    const p = run.players.me!;
    expect(Math.hypot(p.x - C, p.y - C)).toBeLessThan(10);
    stock(run, recipeCost(run, RECIPE.axe_1!));
    expect(craft(run, p, 'axe_1', 1, [])).toBe(true);
    expect(run.axe).toBe(1);
    expect(craft(run, p, 'axe_1', 1, [])).toBe(false);
  });
});

describe('prices measured against income', () => {
  it("cost minutes of a camp's income: a few for your own land's gear, far more for the lands ahead", () => {
    const run = fresh();
    // the owner's case: 600K souls a second, the first boss down (two lands open), the second not yet
    run.flags.inc_me = 6e5;
    run.bosses[BIOMES[0]!.boss] = 1;
    expect(landsOpen(run)).toBe(2);
    const min = (id: string): number => recipeSouls(run, RECIPE[id]!) / 6e5 / 60;
    // your own land's gear levels off toward its cap
    expect(recipeSouls(run, RECIPE.sword1!)).toBeLessThanOrEqual(Math.max(Math.round(RECIPE.sword1!.souls * B.cost.souls), Math.round(priceCap(run, 'me', 1, 1))));
    // (the land opens at this income: 4 minutes of it, bent toward a cap of 10 minutes)
    expect(recipeSouls(run, RECIPE.sword1!) / priceCap(run, 'me', 1, 1)).toBeCloseTo(1 - Math.exp(-B.cost.min[1]! / B.cost.capMin), 2);
    expect(min('sword2')).toBeCloseTo(B.cost.min[2]!, 5);
    expect(recipeSouls(run, RECIPE.sword2!)).toBeGreaterThanOrEqual(3.6e8);
    expect(min('sword3')).toBeCloseTo(B.cost.min[3]!, 5);
    expect(min('sword4')).toBeCloseTo(B.cost.min[3]! * B.cost.beyond, 5);
    // an older land's gear levels off toward its cap instead of its minutes of income
    expect(recipeSouls(run, RECIPE.sword0!)).toBeLessThanOrEqual(Math.max(Math.round(RECIPE.sword0!.souls * B.cost.souls), Math.round(priceCap(run, 'me', 0, 1))));
    // the anvil and building scale the same way; walls and floors never do
    expect(temperCost(run, rollItem(run, 'sword2', 0)).souls).toBeGreaterThan(1e8);
    expect(pieceCost(run, 'chest2').souls).toBe(Math.round(6e5 * 60 * B.cost.min[2]! * B.cost.piece.store!));
    expect(pieceCost(run, 'wallStone').souls).toBe(0);
    // with no income yet, the listed price stands
    const early = fresh();
    expect(recipeSouls(early, RECIPE.sword2!)).toBe(Math.round(RECIPE.sword2!.souls * B.cost.souls));
  });

  it('a Workbench costs about its minutes of income at first, then levels off toward 10,000 souls and never passes it', () => {
    const run = fresh();
    // the first land opens at the start, with no income yet
    run.flags.open_me_0 = 0;
    const at = (inc: number): number => {
      run.flags.inc_me = inc;
      return pieceCost(run, 'bench').souls;
    };
    const mins = 60 * B.cost.min[1]! * B.cost.piece.Stations!;
    expect(at(0.2)).toBeGreaterThan(0.2 * mins * 0.95);
    let last = 0;
    for (const inc of [1, 3, 10, 30, 100, 1e3, 1e5, 1e9]) {
      const s = at(inc);
      expect(s).toBeGreaterThanOrEqual(last);
      expect(s).toBeLessThanOrEqual(10_000);
      last = s;
    }
    expect(at(1e9)).toBeGreaterThan(9_900);
    // gear of the land you are in levels off the same way; the next land's costs its full minutes
    run.flags.inc_me = 6e5;
    expect(recipeSouls(run, RECIPE.sword0!)).toBeLessThanOrEqual(Math.max(Math.round(RECIPE.sword0!.souls * B.cost.souls), Math.round(priceCap(run, 'me', 0, 1))));
    expect(recipeSouls(run, RECIPE.sword1!) / 6e5 / 60).toBeCloseTo(B.cost.min[2]!, 5);
  });

  it("a land's prices level off at minutes of the income it opened at: the second land opened at 60K/s prices its armour in the millions", () => {
    const run = fresh();
    run.flags.inc_me = 60_000;
    run.bosses[BIOMES[0]!.boss] = 1;
    step(run, {}, [], 1 / 60);
    expect(run.flags.open_me_1).toBeGreaterThan(50_000);
    const helm = recipeSouls(run, RECIPE.helm1!);
    expect(helm).toBeGreaterThan(60_000 * 60);
    // however rich you get, it stays under its cap
    run.flags.inc_me = 1e12;
    expect(recipeSouls(run, RECIPE.helm1!)).toBeLessThanOrEqual(priceCap(run, 'me', 1, B.cost.group.Armour!) + 1);
    // a smelt of an older land: well over 100,000 at that income
    run.flags.inc_me = 60_000;
    expect(recipeSouls(run, RECIPE.bar0!)).toBeGreaterThan(100_000);
  });

  it('the income behind prices drifts toward the real one instead of jumping', () => {
    const run = fresh();
    run.gens.sprite = 50;
    const real = sps(run);
    expect(real).toBeGreaterThan(0);
    run.flags.inc_me = 0;
    step(run, {}, [], 1 / 60);
    expect(run.flags.inc_me).toBeGreaterThan(0);
    expect(run.flags.inc_me).toBeLessThan(real * 0.01);
    for (let i = 0; i < 60 * 300; i++) step(run, {}, [], 1 / 60);
    expect(run.flags.inc_me! / sps(run)).toBeGreaterThan(0.9);
  });
});
