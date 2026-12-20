// Co-op rules: a bigger party makes the world harder (B.party), and own-camps worlds (Run.split = 1) give every player
// a Soulstone, camp and economy of their own, with guilds for sharing stations.
import { describe, expect, it } from 'vitest';
import { addPlayer, newRun } from '../../src/core/ascend';
import { campOf, econOf, knowsPiece, knowsRecipe, onMap, sameGuild, stoneOf } from '../../src/core/camp';
import { pieceCost } from '../../src/core/build';
import { craftBlock, recipeCost } from '../../src/core/craft';
import { addSouls, buyGen, sps, stones } from '../../src/core/economy';
import { checkAchievements, runValue } from '../../src/core/achievements';
import { newProfile } from '../../src/core/ascend';
import { partyScale, partySize, spawnEnemy, step } from '../../src/core/sim';
import type { Input, Intent, Run } from '../../src/core/types';
import { C, CAMP_SITES, genAt, key } from '../../src/core/world';
import { B } from '../../src/data/balance';
import { RECIPE } from '../../src/data/recipes';

const DT = 1 / 60;
const idle = (): Input => ({ mx: 0, my: 0, ax: 1, ay: 0, atk: false, sprint: false });
const world = (split: 0 | 1, seed = 777): Run => {
  const run = newRun({ seed, universe: 1, diff: 4, echo: {}, achN: 0, hostId: 'me', name: 'Me', look: 0 });
  run.split = split;
  return run;
};
const act = (run: Run, ...its: [string, Intent][]): void => void step(run, {}, its, DT);

describe('a bigger party makes the world harder', () => {
  it('every factor is 1 alone and grows with each player', () => {
    const run = world(0);
    expect(partySize(run)).toBe(1);
    expect(partyScale(run)).toEqual({ n: 1, hp: 1, dmg: 1, spawn: 1, raid: 1, hunt: 1 });
    let last = partyScale(run);
    for (let n = 2; n <= 4; n++) {
      addPlayer(run, `g${n}`, `G${n}`, n);
      const s = partyScale(run);
      expect(s.n).toBe(n);
      for (const k of ['hp', 'dmg', 'raid', 'hunt'] as const) expect(s[k]).toBeGreaterThan(last[k]);
      expect(s.spawn).toBeGreaterThanOrEqual(last.spawn);
      // enemy health at least keeps pace with the team's damage
      expect(s.hp).toBeGreaterThanOrEqual(n);
      // a raid on a shared home never gets easier for each player: damage x hunters / players >= one player's
      expect((s.dmg * s.raid) / n).toBeGreaterThanOrEqual(1);
      last = s;
    }
    // someone away does not count
    run.players.g4!.on = 0;
    expect(partySize(run)).toBe(3);
  });

  it('a boss mid-fight gains health when someone joins and loses it when they leave', () => {
    const run = world(0);
    act(run);
    const boss = spawnEnemy(run, 'bramblehide', C + 120, C, 0)!;
    const hp0 = boss.mhp;
    boss.hp = hp0 * 0.5;
    addPlayer(run, 'g2', 'Two', 1);
    act(run);
    const k = 1 + B.party.hp;
    expect(boss.mhp).toBeCloseTo(hp0 * k, 3);
    expect(boss.hp / boss.mhp).toBeCloseTo(0.5, 3);
    run.players.g2!.on = 0;
    act(run);
    expect(boss.mhp).toBeCloseTo(hp0, 3);
    expect(boss.hp / boss.mhp).toBeCloseTo(0.5, 3);
  });

  it('enemies made for a party are tougher and hit harder', () => {
    const solo = world(0);
    const duo = world(0);
    addPlayer(duo, 'g2', 'Two', 1);
    const a = spawnEnemy(solo, 'slime', C + 100, C, 1)!;
    const b = spawnEnemy(duo, 'slime', C + 100, C, 1)!;
    expect(b.mhp / a.mhp).toBeCloseTo(1 + B.party.hp, 1);
  });
});

describe('own camps', () => {
  it('a shared world has one camp for everyone, as before', () => {
    const run = world(0);
    addPlayer(run, 'g2', 'Two', 1);
    expect(econOf(run, 'g2')).toBe(run);
    expect(campOf(run, 'g2')).toBeNull();
    expect(stones(run)).toHaveLength(1);
    expect(sameGuild(run, 'me', 'g2')).toBe(true);
    // guild intents do nothing here
    act(run, ['me', { t: 'guild', op: 'invite', id: 'g2' }]);
    expect(run.players.me!.guild).toBe('');
    expect(run.players.g2!.ginv).toEqual([]);
  });

  it('every player gets a Soulstone of their own nearby, in a clearing, and keeps it when they come back', () => {
    const run = world(1);
    const g2 = addPlayer(run, 'g2', 'Two', 1);
    const g3 = addPlayer(run, 'g3', 'Three', 2);
    const s1 = stoneOf(run, 'me');
    const s2 = stoneOf(run, 'g2');
    const s3 = stoneOf(run, 'g3');
    expect(s1).toEqual({ x: C, y: C });
    for (const s of [s2, s3]) {
      const d = Math.hypot(s.x - C, s.y - C);
      expect(d).toBeGreaterThan(12);
      expect(d).toBeLessThan(22);
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) expect(genAt(run.world.seed, s.x + dx, s.y + dy).o).toBe(0);
    }
    expect(s2).not.toEqual(s3);
    expect(Math.hypot(g2.x - s2.x, g2.y - s2.y)).toBeLessThan(6);
    expect(stones(run).map((s) => s.id)).toEqual(['me', 'g2', 'g3']);
    // every site is a clearing in a shared world too: the world is one shape
    for (const [x, y] of CAMP_SITES) expect(genAt(world(0).world.seed, x, y).o).toBe(0);
    addSouls(run, 500, true, undefined, 'g2');
    g2.on = 0;
    g3.on = 0;
    addPlayer(run, 'g2', 'Two', 1);
    expect(stoneOf(run, 'g2')).toEqual(s2);
    expect(econOf(run, 'g2').souls).toBe(500);
  });

  it('strikes, auto-breakers, kills and death loss each touch only their own camp', () => {
    const run = world(1);
    const g2 = addPlayer(run, 'g2', 'Two', 1);
    const me = run.players.me!;
    const s2 = stoneOf(run, 'g2');
    g2.x = s2.x + 0.5;
    g2.y = s2.y + 2;
    me.x = C + 0.5;
    me.y = C + 2;
    // the guest strikes their own stone; standing by the host's does nothing for them
    act(run, ['g2', { t: 'strike' }]);
    const c2 = campOf(run, 'g2')!;
    expect(c2.souls).toBeGreaterThan(0);
    expect(c2.stone).toBeGreaterThan(0);
    expect(run.souls).toBe(0);
    g2.x = C + 0.5;
    g2.y = C + 2.5;
    const before = c2.souls;
    act(run, ['g2', { t: 'strike' }]);
    expect(c2.souls).toBe(before);
    // auto-breakers feed the camp that bought them
    c2.souls = 1000;
    expect(buyGen(run, 'sprite', 5, 'g2')).toBe(true);
    expect(c2.gens.sprite).toBe(5);
    expect(run.gens.sprite ?? 0).toBe(0);
    expect(sps(run, 'g2')).toBeGreaterThan(0);
    expect(sps(run)).toBe(0);
    const s0 = c2.souls;
    for (let i = 0; i < 60; i++) act(run);
    expect(c2.souls).toBeGreaterThan(s0);
    expect(run.souls).toBe(0);
    // the host buys with the host's souls only
    expect(buyGen(run, 'sprite', 1)).toBe(false);
    // a guest away earns nothing
    g2.on = 0;
    const s1 = c2.souls;
    for (let i = 0; i < 60; i++) act(run);
    expect(c2.souls).toBe(s1);
    g2.on = 1;
    // kill souls go to the killer's camp
    g2.x = C + 140;
    g2.y = C;
    const e = spawnEnemy(run, 'slime', C + 141, C, 0)!;
    e.hp = 0.01;
    g2.ax = 1;
    g2.ay = 0;
    const k0 = c2.souls;
    const hostSouls = run.souls;
    const inp: Record<string, Input> = { g2: { ...idle(), atk: true } };
    for (let i = 0; i < 30 && run.enemies.includes(e); i++) step(run, inp, [], DT);
    expect(c2.souls).toBeGreaterThan(k0);
    expect(run.souls).toBe(hostSouls);
    expect(c2.earned).toBeGreaterThan(0);
    // a fall costs the fallen player's camp
    run.souls = 1000;
    c2.souls = 1000;
    g2.hp = 1;
    g2.inv = 0;
    const boss = spawnEnemy(run, 'bramblehide', g2.x + 1, g2.y, 3)!;
    for (let i = 0; i < 60 * 8 && g2.dead <= 0; i++) {
      g2.inv = 0;
      g2.hp = Math.min(g2.hp, 1);
      step(run, {}, [], DT);
    }
    expect(boss).toBeDefined();
    expect(g2.dead).toBeGreaterThan(0);
    expect(c2.souls).toBeLessThan(1000);
    expect(run.souls).toBe(1000);
  });

  it('materials and building costs belong to each camp, and stations to their builder and guild', () => {
    const run = world(1);
    const g2 = addPlayer(run, 'g2', 'Two', 1);
    const me = run.players.me!;
    me.x = C + 0.5;
    me.y = C + 6.5;
    g2.x = C + 2.5;
    g2.y = C + 6.5;
    me.mats = { wood0: 10 + pieceCost(run, 'bench').mats.wood0! };
    // the guest has no wood: they cannot build with the host's
    act(run, ['g2', { t: 'build', id: 'bench', x: C + 3, y: C + 8 }]);
    expect(run.world.pieces[key(C + 3, C + 8)]).toBeUndefined();
    act(run, ['me', { t: 'build', id: 'bench', x: C + 1, y: C + 8 }]);
    expect(run.world.pieces[key(C + 1, C + 8)]?.id).toBe('bench');
    expect(run.world.pieces[key(C + 1, C + 8)]?.o).toBe('me');
    expect(me.mats.wood0).toBe(10);
    // the guest has what a flint sword needs, but the bench is the host's
    const sword = RECIPE.sword0!;
    const c2 = campOf(run, 'g2')!;
    g2.mats = { ...recipeCost(run, sword) };
    c2.souls = 1e6;
    expect(craftBlock(run, g2, sword)).toBe('Needs a Workbench nearby.');
    expect(craftBlock(run, me, sword)).not.toBe('Needs a Workbench nearby.');
    expect(onMap(run, 'me', 'g2')).toBe(false);
    // a guild: invite, then accept
    act(run, ['me', { t: 'guild', op: 'invite', id: 'g2' }]);
    expect(run.players.me!.guild).toBe('me');
    expect(g2.ginv).toEqual(['me']);
    expect(craftBlock(run, g2, sword)).toBe('Needs a Workbench nearby.');
    // accepting a guild that did not ask does nothing
    act(run, ['g2', { t: 'guild', op: 'accept', id: 'nobody' }]);
    expect(g2.guild).toBe('');
    act(run, ['g2', { t: 'guild', op: 'accept', id: 'me' }]);
    expect(g2.guild).toBe('me');
    expect(sameGuild(run, 'g2', 'me')).toBe(true);
    expect(onMap(run, 'me', 'g2')).toBe(true);
    expect(craftBlock(run, g2, sword)).toBeNull();
    act(run, ['g2', { t: 'craft', id: 'sword0' }]);
    expect(g2.bar.some((h) => h?.k === 'item' && h.it.b === 'sword0')).toBe(true);
    // the craft cost the guest's camp, not the host's
    expect(c2.souls).toBeLessThan(1e6);
    expect(me.mats.wood0).toBe(10);
    // leaving the guild takes the bench away again (and a guild of one is no guild)
    act(run, ['g2', { t: 'guild', op: 'leave' }]);
    expect(g2.guild).toBe('');
    expect(run.players.me!.guild).toBe('');
    expect(craftBlock(run, g2, sword)).toBe('Needs a Workbench nearby.');
  });

  it('achievement numbers come from the player\'s own camp', () => {
    const run = world(1);
    addPlayer(run, 'g2', 'Two', 1);
    addSouls(run, 5000, false, undefined, 'g2');
    expect(runValue(run, 'earned', 'g2')).toBe(5000);
    expect(runValue(run, 'earned')).toBe(0);
    expect(checkAchievements(newProfile(), run, 1, 'g2')).toBeDefined();
  });
});

describe('recipes and pieces show once their materials were held', () => {
  it('knows a recipe only after every material in it has been held, even after it is spent', () => {
    for (const split of [0, 1] as const) {
      const run = world(split);
      addPlayer(run, 'g2', 'Two', 1);
      const sword = RECIPE.sword0!;
      const mats = Object.keys(sword.cost);
      expect(knowsRecipe(run, 'g2', 'sword0')).toBe(false);
      expect(knowsPiece(run, 'g2', 'bench')).toBe(false);
      const ec = run.players.g2!;
      ec.mats[mats[0]!] = 1;
      act(run);
      if (mats.length > 1) expect(knowsRecipe(run, 'g2', 'sword0')).toBe(false);
      for (const m of mats) ec.mats[m] = 1;
      ec.mats.wood0 = 1;
      act(run);
      expect(knowsRecipe(run, 'g2', 'sword0')).toBe(true);
      expect(knowsPiece(run, 'g2', 'bench')).toBe(true);
      // spent: still known
      for (const m of Object.keys(ec.mats)) ec.mats[m] = 0;
      expect(knowsRecipe(run, 'g2', 'sword0')).toBe(true);
      // the other camp (own-camps world) has not held them
      if (split) expect(knowsRecipe(run, 'me', 'sword0')).toBe(false);
    }
  });

  it('refuses to craft or build what is not known yet', () => {
    const run = world(0);
    const me = run.players.me!;
    me.x = C + 0.5;
    me.y = C + 6.5;
    expect(craftBlock(run, me, RECIPE.sword0!)).toBe('You have not found what this needs yet.');
    act(run, ['me', { t: 'build', id: 'bench', x: C + 1, y: C + 8 }]);
    expect(run.world.pieces[key(C + 1, C + 8)]).toBeUndefined();
    // a save from before this started knows what it holds
    const old = world(0);
    old.mats = { wood0: 10 };
    delete old.held;
    expect(knowsPiece(old, 'me', 'bench')).toBe(true);
  });
});
