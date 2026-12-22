// Levels, the level gap, mini-boss dens, summoning bosses at their altars, boss cores and one job per station.
import { describe, expect, it } from 'vitest';
import { addPlayer, newRun } from '../../src/core/ascend';
import { craftBlock, recipeCost, rollItem } from '../../src/core/craft';
import { enemyLevel, gapMul, itemLevel, levelColor, levelGap, playerLevel, toolLevel } from '../../src/core/level';
import { hitEnemy, interactTarget, miniOf, spawnEnemy, step } from '../../src/core/sim';
import { playerStats } from '../../src/core/mods';
import type { Fx, Intent, Run } from '../../src/core/types';
import { C, CAMP_SITES, O, biomeAt, denPois, fixedPois, key, objAt, waterAt } from '../../src/core/world';
import { B } from '../../src/data/balance';
import { BIOMES } from '../../src/data/biomes';
import { ENEMY } from '../../src/data/enemies';
import { BASES } from '../../src/data/items';
import { PIECE } from '../../src/data/pieces';
import { RECIPE, RECIPES } from '../../src/data/recipes';

const DT = 1 / 60;
const world = (seed = 909, universe = 1): Run => {
  const run = newRun({ seed, universe, diff: 4, echo: {}, achN: 0, hostId: 'me', name: 'Me', look: 0 });
  step(run, {}, [], DT);
  return run;
};
const act = (run: Run, ...its: [string, Intent][]): Fx[] => step(run, {}, its, DT);
/** put on a full set of one tier: weapon in hand, helm, chest and legs */
const suit = (run: Run, id: string, tier: number, q = 1): void => {
  const p = run.players[id]!;
  p.bar[0] = { k: 'item', it: { ...rollItem(run, `sword${tier}`, 0), q } };
  p.hand = 0;
  for (const s of ['helm', 'chest', 'legs'] as const) p.eq[s] = { ...rollItem(run, `${s}${tier}`, 0), q };
};

describe('levels', () => {
  it('gear has a level from its tier, quality and temper; a player is the average of hand and armour', () => {
    const run = world();
    const it = { ...rollItem(run, 'sword2', 0), q: 1, l: 0 };
    expect(itemLevel(it)).toBe(20 + B.level.item.base + 1);
    expect(itemLevel({ ...it, q: 3 })).toBe(itemLevel(it) + 2);
    expect(itemLevel({ ...it, l: 4 })).toBe(itemLevel(it) + 2);
    expect(toolLevel(3)).toBe(20 + B.level.tool);
    const p = run.players.me!;
    expect(playerLevel(run, p)).toBe(0);
    suit(run, 'me', 2);
    expect(playerLevel(run, p)).toBe(itemLevel(it));
    // a missing armour piece counts as nothing
    p.eq.helm = null;
    expect(playerLevel(run, p)).toBe(Math.floor((3 * itemLevel(it)) / 4));
  });

  it('enemies: about ten a land; elites, mini-bosses and bosses above; Mister Hush far above; not raised by universe', () => {
    for (const u of [1, 4]) {
      const run = world(909, u);
      const ub = (u - 1) * B.enemy.perUniverse;
      for (let b = 0; b < 6; b++) {
        for (const [k] of BIOMES[b]!.spawns) {
          const lv = enemyLevel(run, spawnEnemy(run, k, C + 60, C, b + ub)!);
          expect(lv).toBeGreaterThanOrEqual(10 * b + 1);
          expect(lv).toBeLessThanOrEqual(10 * b + 5);
        }
        const elite = spawnEnemy(run, BIOMES[b]!.spawns[0]![0], C + 60, C, b + ub, { el: 'big' })!;
        expect(enemyLevel(run, elite)).toBe(enemyLevel(run, { ...elite, el: '' }) + B.level.enemy.elite);
        expect(enemyLevel(run, spawnEnemy(run, miniOf(b)!, C + 60, C, b + ub)!)).toBe(10 * b + B.level.enemy.mini);
        expect(enemyLevel(run, spawnEnemy(run, BIOMES[b]!.boss, C + 60, C, b + ub)!)).toBe(10 * b + B.level.enemy.boss);
      }
      expect(enemyLevel(run, spawnEnemy(run, 'king', C + 60, C, 5)!)).toBe(B.level.enemy.king);
    }
  });

  it('the gap: 3-4 under is worse, 5+ under deals almost nothing and takes far more; above helps a little', () => {
    expect(gapMul(0)).toEqual({ deal: 1, take: 1 });
    expect(gapMul(3).deal).toBeLessThan(0.8);
    expect(gapMul(4).deal).toBeLessThan(gapMul(3).deal);
    expect(gapMul(5).deal).toBeLessThanOrEqual(0.1);
    expect(gapMul(5).take).toBeGreaterThanOrEqual(2.5);
    expect(gapMul(8).deal).toBeLessThan(gapMul(5).deal);
    expect(gapMul(8).take).toBeGreaterThan(gapMul(5).take);
    expect(gapMul(-3).deal).toBeGreaterThan(1);
    expect(gapMul(-50)).toEqual(gapMul(-B.level.overMax));
  });

  it('hits and blows follow the gap, and the level shows yellow 3-4 above you, red 5+', () => {
    const run = world();
    const p = run.players.me!;
    suit(run, 'me', 2);
    const st = playerStats(run, p);
    const e2 = spawnEnemy(run, 'ooze', p.x + 30, p.y, 2)!;
    const e3 = spawnEnemy(run, 'ooze', p.x + 30, p.y, 3)!;
    expect(levelGap(run, p, e2)).toBeLessThan(B.level.yellow);
    expect(levelGap(run, p, e3)).toBeGreaterThanOrEqual(B.level.red);
    expect(levelColor(run, p, e2)).toBe('');
    expect(levelColor(run, p, e3)).toBe('red');
    const hit = (e: typeof e2): number => {
      e.hp = e.mhp = 1e12;
      hitEnemy(run, e, p, st, 1000, [], { crit: -1e6 });
      return 1e12 - e.hp;
    };
    const near = hit(e2);
    const far = hit(e3);
    expect(far / near).toBeLessThan(0.15);
    // taking: the same blow from far above hurts far more
    const before = p.hp;
    p.inv = 0;
    run.shots.push({ id: 1, x: p.x, y: p.y - 0.3, vx: 0, vy: 0, dmg: 10, o: '', life: 1, r: 0.3, k: 'orb', pierce: 0, crit: 0, h: [], lv: enemyLevel(run, e3) });
    step(run, {}, [], DT);
    const tookFar = before - p.hp;
    p.hp = before;
    p.inv = 0;
    run.shots.push({ id: 2, x: p.x, y: p.y - 0.3, vx: 0, vy: 0, dmg: 10, o: '', life: 1, r: 0.3, k: 'orb', pierce: 0, crit: 0, h: [], lv: enemyLevel(run, e2) });
    step(run, {}, [], DT);
    const tookNear = before - p.hp;
    expect(tookFar / tookNear).toBeGreaterThan(2);
  });
});

describe('mini-boss dens', () => {
  it('four in every land, on dry ground, away from the lair, the camps and each other', () => {
    for (const seed of [1, 99, 909, 31337]) {
      const dens = denPois(seed);
      const fixed = fixedPois(seed);
      for (let b = 0; b < 6; b++) {
        const mine = dens.filter((d) => d.b === b);
        expect(mine.length).toBeGreaterThanOrEqual(4);
        expect(mine.length).toBeLessThanOrEqual(4);
        const lair = fixed.find((q) => q.t === 'lair' && q.b === b)!;
        for (const d of mine) {
          expect(waterAt(seed, d.x, d.y, biomeAt(seed, d.x, d.y))).toBeFalsy();
          expect(Math.hypot(d.x - lair.x, d.y - lair.y)).toBeGreaterThan(20);
          for (const [cx, cy] of CAMP_SITES) expect(Math.hypot(d.x - cx, d.y - cy)).toBeGreaterThan(20);
          for (const q of fixed) if (q !== d) expect(Math.hypot(d.x - q.x, d.y - q.y), `${d.key} by ${q.key}`).toBeGreaterThan(10);
        }
      }
    }
  });

  it('its mini-boss is home when you come, leaves a sigil to each player near, and comes back a day later', () => {
    const run = world();
    const g2 = addPlayer(run, 'g2', 'Two', 1);
    const den = denPois(run.world.seed).find((d) => d.b === 1)!;
    expect(objAt(run.world, den.x, den.y, 0)).toBe(O.den);
    const me = run.players.me!;
    for (const p of [me, g2]) {
      p.x = den.x + 0.5;
      p.y = den.y + 7.5;
    }
    for (let i = 0; i < 40; i++) act(run);
    const kind = miniOf(1)!;
    const mini = run.enemies.find((e) => e.k === kind)!;
    expect(mini).toBeTruthy();
    expect(ENEMY[kind]!.mini).toBe(1);
    // killed: both players near get one
    suit(run, 'me', 1);
    mini.hp = 1;
    hitEnemy(run, mini, me, playerStats(run, me), 1e9, []);
    expect(me.mats.sigil1).toBe(1);
    expect(g2.mats.sigil1).toBe(1);
    // not back before a day, back after
    for (let i = 0; i < 3; i++) act(run);
    expect(run.enemies.some((e) => e.k === kind && e.hp > 0)).toBe(false);
    run.t += B.mini.respawn;
    for (let i = 0; i < 40; i++) act(run);
    expect(run.enemies.some((e) => e.k === kind && e.hp > 0)).toBe(true);
  });
});

describe('summoning a boss', () => {
  it('sleeps until three sigils are offered at its altar, then leaves its core to everyone near', () => {
    const run = world();
    const g2 = addPlayer(run, 'g2', 'Two', 1);
    const lair = fixedPois(run.world.seed).find((q) => q.key === 'lair0')!;
    const me = run.players.me!;
    for (const p of [me, g2]) {
      p.x = lair.x + 1.5;
      p.y = lair.y + 0.5;
    }
    act(run);
    const boss = BIOMES[0]!.boss;
    expect(run.enemies.some((e) => e.k === boss)).toBe(false);
    const t = interactTarget(run, me)!;
    expect(t.label).toMatch(/^Summon Old Bramblehide \(3 Briar Heart\)/);
    me.mats.sigil0 = 2;
    const fx = act(run, ['me', { t: 'poi', key: 'lair0#altar' }]);
    expect(run.enemies.some((e) => e.k === boss)).toBe(false);
    expect(fx.some((f) => f.t === 'toast' && /It takes 3/.test(f.msg))).toBe(true);
    me.mats.sigil0 = 3;
    const fx2 = act(run, ['me', { t: 'poi', key: 'lair0#altar' }]);
    expect(fx2.some((f) => f.t === 'summon' && f.b === 0)).toBe(true);
    expect(me.mats.sigil0 ?? 0).toBe(0);
    const e = run.enemies.find((x) => x.k === boss)!;
    expect(e).toBeTruthy();
    // a second offering while it is awake does nothing
    me.mats.sigil0 = 3;
    act(run, ['me', { t: 'poi', key: 'lair0#altar' }]);
    expect(run.enemies.filter((x) => x.k === boss && x.hp > 0)).toHaveLength(1);
    expect(me.mats.sigil0).toBe(3);
    e.hp = 1;
    hitEnemy(run, e, me, playerStats(run, me), 1e9, []);
    expect(run.bosses[boss]).toBe(1);
    for (const p of [me, g2]) {
      expect(p.mats.core0).toBeGreaterThanOrEqual(B.mini.cores[0]!);
      expect(p.mats.core0).toBeLessThanOrEqual(B.mini.cores[1]!);
    }
    // it can be woken again, free, but only once a day has passed since it fell (like a den's mini-boss)
    me.mats.sigil0 = 0;
    const fx3 = act(run, ['me', { t: 'poi', key: 'lair0#altar' }]);
    expect(run.enemies.some((x) => x.k === boss && x.hp > 0)).toBe(false);
    expect(fx3.some((f) => f.t === 'toast' && /gathering itself/.test(f.msg))).toBe(true);
    expect(interactTarget(run, me)!.label).toMatch(/returns in \d+ min/);
    run.t += B.mini.respawn;
    expect(interactTarget(run, me)!.label).toMatch(/\(free\)/);
    act(run, ['me', { t: 'poi', key: 'lair0#altar' }]);
    expect(run.enemies.some((x) => x.k === boss && x.hp > 0)).toBe(true);
    expect(me.mats.sigil0 ?? 0).toBe(0);
  });

  it('armour past the first land takes just one boss core', () => {
    for (const r of RECIPES) {
      if (r.group !== 'Armour' || r.tier < 1) continue;
      const cores = Object.entries(recipeCost(world(), r)).filter(([m]) => m.startsWith('core'));
      expect(cores, r.id).toEqual([[`core${Math.min(5, r.tier - 1)}`, 1]]);
    }
  });
});

describe('stations do one job each, and bosses gate the next land', () => {
  it('gear and tools at the Workbench, bars at the Forge, brews at the Pot, relics at the Anvil', () => {
    for (const r of RECIPES) {
      if (r.group === 'Weapons' || r.group === 'Armour' || r.group === 'Trinkets') expect(r.station, r.id).toBe('bench');
      else if (r.group === 'Tools') expect(r.station, r.id).toBe(r.tier === 1 ? 'hand' : 'bench');
      else if (r.group === 'Smelting') expect(r.station, r.id).toBe(r.id === 'bar6' ? 'anvil' : 'forge');
      else if (r.group === 'Potions' || r.group === 'Food') expect(r.station, r.id).toBe('pot');
      else if (r.group === 'Relics') expect(r.station, r.id).toBe('anvil');
    }
    const run = world();
    const p = run.players.me!;
    run.world.pieces[key(Math.floor(p.x) + 2, Math.floor(p.y))] = { id: 'forge', hp: 600 };
    run.world.rev++;
    p.mats = { ...RECIPE.sword1!.cost };
    act(run);
    expect(craftBlock(run, p, RECIPE.sword1!)).toBe('Needs a Workbench nearby.');
  });

  it("the next land's gear, tools and stations need the last boss's core; the Forge a sigil", () => {
    for (const b of BASES) {
      const r = RECIPE[b.id]!;
      if (b.tier >= 1) expect(r.cost[`core${Math.min(5, b.tier - 1)}`], b.id).toBeGreaterThan(0);
      else expect(Object.keys(r.cost).some((m) => m.startsWith('core')), b.id).toBe(false);
    }
    for (let k = 2; k <= 6; k++) {
      expect(RECIPE[`axe_${k}`]!.cost[`core${k - 2}`]).toBeGreaterThan(0);
      expect(RECIPE[`pick_${k}`]!.cost[`core${k - 2}`]).toBeGreaterThan(0);
    }
    expect(PIECE.forge!.cost.sigil0).toBeGreaterThan(0);
    expect(PIECE.pot!.cost.core0).toBeGreaterThan(0);
  });
});
