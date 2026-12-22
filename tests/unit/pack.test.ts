// The hand bar, the backpack, storage chests, treasure-chest upgrades, older saves and the Omen Stones.
import { describe, expect, it } from 'vitest';
import { addPlayer, newRun } from '../../src/core/ascend';
import { lairKnown } from '../../src/core/camp';
import { craft, craftBlock, recipeCost, recipeSouls, rollItem } from '../../src/core/craft';
import { playerStats } from '../../src/core/mods';
import { BAR, bestTool, chestsNear, ensurePack, giveTools, haveMat, heldTool, heldWeapon, matSlots, packCap, packUsed, stackOf, storeUsed } from '../../src/core/pack';
import { hitNode, step } from '../../src/core/sim';
import type { Fx, Input, Intent, Run } from '../../src/core/types';
import { biomeAt, C, fixedPois, genAt, key, O, objAt, omenPois, waterAt } from '../../src/core/world';
import { B } from '../../src/data/balance';
import { BIOMES } from '../../src/data/biomes';
import { RECIPE } from '../../src/data/recipes';
import { BASE } from '../../src/data/items';

const DT = 1 / 60;
const world = (split: 0 | 1 = 0, seed = 4242): Run => {
  const run = newRun({ seed, universe: 1, diff: 4, echo: {}, achN: 0, hostId: 'me', name: 'Me', look: 0 });
  run.split = split;
  step(run, {}, [], DT);
  return run;
};
const act = (run: Run, ...its: [string, Intent][]): Fx[] => step(run, {} as Record<string, Input>, its, DT);
/** the nearest tile (around the stone) holding an object of a kind in land 0 */
const findObj = (run: Run, o: number): [number, number] => {
  for (let r = 3; r < 60; r++)
    for (let a = 0; a < r * 8; a++) {
      const x = Math.floor(C + Math.cos((a / (r * 8)) * 6.283) * r);
      const y = Math.floor(C + Math.sin((a / (r * 8)) * 6.283) * r);
      if (objAt(run.world, x, y, run.t) === o && BIOMES[Math.min(5, genAt(run.world.seed, x, y).b)]!.tier === 0) return [x, y];
    }
  throw new Error('none near');
};

describe('the hand bar', () => {
  it('only what is in hand counts: a weapon for damage, a tool for gathering', () => {
    const run = world();
    const p = run.players.me!;
    expect(p.bar).toHaveLength(BAR);
    const sword = rollItem(run, 'sword2', 0);
    p.bag.push(sword);
    act(run, ['me', { t: 'bar', i: 3, uid: sword.uid }]);
    expect(p.bag).toHaveLength(0);
    expect(p.bar[3]).toEqual({ k: 'item', it: sword });
    const fists = playerStats(run, p).dmg;
    expect(heldWeapon(p)).toBeNull();
    act(run, ['me', { t: 'hand', i: 3 }]);
    expect(p.hand).toBe(3);
    expect(heldWeapon(p)).toBe(sword);
    expect(playerStats(run, p).dmg).toBeGreaterThan(fists);
    // tools: owned, but they count only in hand
    run.axe = 2;
    run.pick = 2;
    giveTools(run, p, 2, 2);
    const ai = p.bar.findIndex((h) => BASE[h?.it.b ?? '']?.tool === 'axe');
    const pi = p.bar.findIndex((h) => BASE[h?.it.b ?? '']?.tool === 'pick');
    expect(ai).toBeGreaterThanOrEqual(0);
    expect(pi).toBeGreaterThanOrEqual(0);
    expect(heldTool(run, p, 'axe')).toBe(0);
    act(run, ['me', { t: 'hand', i: ai }]);
    expect(heldTool(run, p, 'axe')).toBe(2);
    expect(heldTool(run, p, 'pick')).toBe(0);
    // a slot out of range does nothing; emptying a slot puts the weapon back in the backpack
    act(run, ['me', { t: 'hand', i: 9 }]);
    expect(p.hand).toBe(ai);
    act(run, ['me', { t: 'bar', i: 3 }]);
    expect(p.bar[3]).toBeNull();
    expect(p.bag).toContain(sword);
  });

  it('chops faster with the axe in hand, and ore needs the pickaxe in hand', () => {
    const run = world();
    const p = run.players.me!;
    giveTools(run, p, 1, 1);
    const st = playerStats(run, p);
    const [tx, ty] = findObj(run, O.tree);
    // bare hands still chop a tier-0 tree, slowly
    p.hand = p.bar.findIndex((h) => h === null);
    hitNode(run, p, st, tx, ty, O.tree, []);
    const bare = 5 - (run.world.nhp[key(tx, ty)] ?? 0);
    delete run.world.nhp[key(tx, ty)];
    p.hand = p.bar.findIndex((h) => BASE[h?.it.b ?? '']?.tool === 'axe');
    hitNode(run, p, st, tx, ty, O.tree, []);
    const withAxe = 5 - (run.world.nhp[key(tx, ty)] ?? 0);
    expect(withAxe).toBeGreaterThan(bare * 1.8);
    // ore: refused without the pickaxe in hand (the toast says to take it in hand)
    const [ox, oy] = findObj(run, O.ore);
    const fx: Fx[] = [];
    hitNode(run, p, st, ox, oy, O.ore, fx);
    expect(run.world.nhp[key(ox, oy)]).toBeUndefined();
    expect(fx.some((f) => f.t === 'toast' && /pickaxe in hand/.test(f.msg))).toBe(true);
    p.hand = p.bar.findIndex((h) => BASE[h?.it.b ?? '']?.tool === 'pick');
    hitNode(run, p, st, ox, oy, O.ore, []);
    expect(run.world.nhp[key(ox, oy)] !== undefined || run.world.gone[key(ox, oy)] !== undefined).toBe(true);
  });

  it('a crafted weapon or tool lands on the bar', () => {
    const run = world();
    const p = run.players.me!;
    run.souls = 1e9;
    for (const [m, n] of Object.entries(recipeCost(run, RECIPE.axe_1!))) p.mats[m] = n;
    expect(craft(run, p, 'axe_1', 1, [])).toBe(true);
    expect(p.bar.some((h) => BASE[h?.it.b ?? '']?.tool === 'axe')).toBe(true);
  });

  it('tools are your own: made again and again, taken off the bar, salvaged one at a time, never in bulk', () => {
    const run = world();
    const p = run.players.me!;
    run.souls = 1e9;
    const stock = (): void => {
      for (const [m, n] of Object.entries(recipeCost(run, RECIPE.axe_1!))) p.mats[m] = (p.mats[m] ?? 0) + n;
    };
    stock();
    expect(craft(run, p, 'axe_1', 1, [])).toBe(true);
    stock();
    expect(craft(run, p, 'axe_1', 1, [])).toBe(true);
    const axes = p.bar.filter((h) => BASE[h?.it.b ?? '']?.tool === 'axe');
    expect(axes).toHaveLength(2);
    expect(run.axe).toBe(1);
    // off the bar into the backpack
    const i = p.bar.findIndex((h) => BASE[h?.it.b ?? '']?.tool === 'axe');
    const uid = p.bar[i]!.it.uid;
    act(run, ['me', { t: 'bar', i }]);
    expect(p.bar[i]).toBeNull();
    expect(p.bag.some((it) => it.uid === uid)).toBe(true);
    // bulk salvage leaves it; salvaging it on its own takes it
    act(run, ['me', { t: 'salvageAll', q: 7 }]);
    expect(p.bag.some((it) => it.uid === uid)).toBe(true);
    act(run, ['me', { t: 'salvage', uid }]);
    expect(p.bag.some((it) => it.uid === uid)).toBe(false);
    // back on the bar from the backpack
    stock();
    expect(craft(run, p, 'axe_1', 1, [])).toBe(true);
    const j = p.bar.findIndex((h) => BASE[h?.it.b ?? '']?.tool === 'axe');
    const u2 = p.bar[j]!.it.uid;
    act(run, ['me', { t: 'bar', i: j }]);
    act(run, ['me', { t: 'bar', i: 7, uid: u2 }]);
    expect(p.bar[7]?.it.uid).toBe(u2);
  });

  it('in a shared camp, gear and tools cost the purse 1/2, 1/3, 1/4 with 2, 3, 4 players on; potions do not', () => {
    const run = world();
    const gear = RECIPE.sword2!;
    const pot = RECIPE.potion1!;
    const one = recipeSouls(run, gear, 'me');
    const potOne = recipeSouls(run, pot, 'me');
    addPlayer(run, 'b', 'B', 0);
    expect(recipeSouls(run, gear, 'me') / one).toBeCloseTo(1 / 2, 2);
    addPlayer(run, 'c', 'C', 0);
    expect(recipeSouls(run, gear, 'me') / one).toBeCloseTo(1 / 3, 2);
    addPlayer(run, 'd', 'D', 0);
    expect(recipeSouls(run, gear, 'me') / one).toBeCloseTo(1 / 4, 2);
    expect(recipeSouls(run, RECIPE.pick_3!, 'me') / recipeSouls(run, RECIPE.pick_3!, 'me')).toBe(1);
    expect(recipeSouls(run, pot, 'me')).toBe(potOne);
    // someone who left does not count
    run.players.d!.on = 0;
    expect(recipeSouls(run, gear, 'me') / one).toBeCloseTo(1 / 3, 2);
    // a Soulstone each (own camps): full price, as alone
    const split = newRun({ seed: 77, universe: 1, diff: 4, echo: {}, achN: 0, hostId: 'me', name: 'Me', look: 0 });
    split.split = 1;
    const solo = recipeSouls(split, gear, 'me');
    addPlayer(split, 'b', 'B', 0);
    addPlayer(split, 'c', 'C', 0);
    expect(recipeSouls(split, gear, 'me')).toBe(solo);
  });

  it("an older save's tool slots become axes and pickaxes of the camp's tier", () => {
    const run = world();
    const p = run.players.me!;
    run.axe = 3;
    run.pick = 0;
    (p.bar as unknown[])[5] = { k: 'tool', tool: 'axe' };
    (p.bar as unknown[])[6] = { k: 'tool', tool: 'pick' };
    ensurePack(run);
    expect(p.bar[5]?.it.b).toBe('axe_3');
    expect(p.bar[6]).toBeNull();
  });

  it('in co-op, a second player can make their own axe after the first one has', () => {
    const run = world();
    addPlayer(run, 'you', 'You', 0);
    const me = run.players.me!;
    const you = run.players.you!;
    run.souls = 1e9;
    for (const q of [me, you]) for (const [m, n] of Object.entries(recipeCost(run, RECIPE.axe_1!))) q.mats[m] = n;
    expect(craft(run, me, 'axe_1', 1, [])).toBe(true);
    expect(craft(run, you, 'axe_1', 1, [])).toBe(true);
    expect(bestTool(you, 'axe')).toBe(1);
    expect(bestTool(me, 'axe')).toBe(1);
  });
});

describe('the backpack', () => {
  it('counts gear one slot each and materials by the stack, and never the bar or worn gear', () => {
    const run = world();
    const p = run.players.me!;
    expect(stackOf('wood0')).toBe(B.pack.stack.wood);
    expect(stackOf('trophy3')).toBe(1);
    expect(matSlots({ wood0: 1 })).toBe(1);
    expect(matSlots({ wood0: B.pack.stack.wood + 1, stone: 3 })).toBe(3);
    expect(packCap(run, p)).toBe(B.pack.base);
    const used = packUsed(run, p);
    p.bar[5] = { k: 'item', it: rollItem(run, 'sword0', 0) };
    p.eq.helm = rollItem(run, 'helm0', 0);
    expect(packUsed(run, p)).toBe(used);
    p.bag.push(rollItem(run, 'ring0', 0));
    expect(packUsed(run, p)).toBe(used + 1);
  });

  it('a full backpack gathers nothing and says so', () => {
    const run = world();
    const p = run.players.me!;
    p.mats = { stone: packCap(run, p) * stackOf('stone') };
    const [bx, by] = findObj(run, O.bush);
    const fx: Fx[] = [];
    hitNode(run, p, playerStats(run, p), bx, by, O.bush, fx);
    expect(run.world.gone[key(bx, by)]).toBeUndefined();
    expect(Object.keys(p.mats)).toEqual(['stone']);
    expect(fx.some((f) => f.t === 'toast' && /backpack is full/.test(f.msg))).toBe(true);
    // and the toast does not repeat every swing
    const again: Fx[] = [];
    hitNode(run, p, playerStats(run, p), bx, by, O.bush, again);
    expect(again.some((f) => f.t === 'toast')).toBe(false);
  });
});

describe('storage chests', () => {
  const chestBy = (run: Run, id: string, dx = 2, o?: string): [number, number] => {
    const p = run.players[id]!;
    const x = Math.floor(p.x) + dx;
    const y = Math.floor(p.y);
    run.world.pieces[key(x, y)] = { id: 'chest', hp: 200, ...(o ? { o } : {}) };
    run.world.rev++;
    return [x, y];
  };

  it('Stack puts in only what the chest already holds', () => {
    const run = world();
    const p = run.players.me!;
    const [x, y] = chestBy(run, 'me');
    p.mats = { stone: 10 };
    act(run, ['me', { t: 'store', x, y, m: 'stone', n: 1 }]);
    const ring = rollItem(run, 'ring0', 0);
    run.world.store![key(x, y)]!.items.push(ring);
    const ring2 = rollItem(run, 'ring0', 0);
    const helm = rollItem(run, 'helm0', 0);
    p.mats = { stone: 9, wood0: 30 };
    p.bag.push(ring2, helm);
    const fx = act(run, ['me', { t: 'store', x, y, stack: 1 }]);
    const s = run.world.store![key(x, y)]!;
    expect(s.mats.stone).toBe(10);
    expect(s.mats.wood0).toBeUndefined();
    expect(p.mats.wood0).toBe(30);
    expect(p.bag).toEqual([helm]);
    expect(s.items.map((it) => it.uid)).toContain(ring2.uid);
    expect(fx.some((f) => f.t === 'sfx')).toBe(true);
    // nothing that matches: says so, moves nothing
    const fx2 = act(run, ['me', { t: 'store', x, y, stack: 1 }]);
    expect(fx2.some((f) => f.t === 'toast' && /already holds/.test(f.msg))).toBe(true);
    expect(p.mats.wood0).toBe(30);
  });

  it('store and take: materials by stack, gear by the piece, up to the chest size', () => {
    const run = world();
    const p = run.players.me!;
    const [x, y] = chestBy(run, 'me');
    p.mats = { wood0: 120, stone: 7 };
    const ring = rollItem(run, 'ring0', 0);
    p.bag.push(ring);
    act(run, ['me', { t: 'store', x, y, m: 'wood0', n: 100 }]);
    expect(p.mats.wood0).toBe(20);
    expect(run.world.store![key(x, y)]!.mats.wood0).toBe(100);
    act(run, ['me', { t: 'store', x, y, all: 1 }]);
    expect(p.mats).toEqual({});
    expect(p.bag).toHaveLength(0);
    expect(storeUsed(run, key(x, y))).toBe(3 + 1 + 1);
    act(run, ['me', { t: 'take', x, y, uid: ring.uid }]);
    expect(p.bag).toEqual([ring]);
    act(run, ['me', { t: 'take', x, y, m: 'stone' }]);
    expect(p.mats.stone).toBe(7);
    // a chest holds B.pack.chest[tier] slots
    p.mats = { stone: (B.pack.chest[0]! + 5) * stackOf('stone') };
    act(run, ['me', { t: 'store', x, y, m: 'stone' }]);
    expect(storeUsed(run, key(x, y))).toBe(B.pack.chest[0]);
    // a chest with things in it cannot be taken down
    act(run, ['me', { t: 'remove', x, y }]);
    expect(run.world.pieces[key(x, y)]).toBeDefined();
  });

  it('crafting draws on chests within reach', () => {
    const run = world();
    const p = run.players.me!;
    run.souls = 1e9;
    const [x, y] = chestBy(run, 'me');
    run.world.pieces[key(x, y + 2)] = { id: 'bench', hp: 100 };
    const cost = recipeCost(run, RECIPE.sword0!);
    // (once carried, so the recipe is known)
    p.mats = { ...cost };
    act(run);
    p.mats = {};
    run.world.store = { [key(x, y)]: { mats: { ...cost }, items: [] } };
    for (const m in cost) expect(haveMat(run, p, m)).toBe(cost[m]);
    expect(craftBlock(run, p, RECIPE.sword0!)).toBeNull();
    expect(craft(run, p, 'sword0', 1, [])).toBe(true);
    expect(run.world.store[key(x, y)]!.mats).toEqual({});
    // out of reach, it does not count
    run.world.store[key(x, y)]!.mats = { ...cost };
    p.x -= B.pack.reach + 3;
    expect(chestsNear(run, p)).toEqual([]);
    expect(haveMat(run, p, Object.keys(cost)[0]!)).toBe(0);
  });

  it("in an own-camps world a chest is its builder's and their guild's", () => {
    const run = world(1);
    const me = run.players.me!;
    const g2 = addPlayer(run, 'g2', 'Two', 1);
    g2.x = me.x + 1;
    g2.y = me.y;
    const [x, y] = chestBy(run, 'me', 2, 'me');
    run.world.store = { [key(x, y)]: { mats: { wood0: 10 }, items: [] } };
    act(run, ['g2', { t: 'take', x, y, m: 'wood0' }]);
    expect(g2.mats.wood0 ?? 0).toBe(0);
    expect(haveMat(run, g2, 'wood0')).toBe(0);
    act(run, ['me', { t: 'guild', op: 'invite', id: 'g2' }], ['g2', { t: 'guild', op: 'accept', id: 'me' }]);
    act(run, ['g2', { t: 'take', x, y, m: 'wood0', n: 4 }]);
    expect(g2.mats.wood0).toBe(4);
  });
});

describe('treasure chests', () => {
  it('the first in each land always makes the backpack bigger, and a full backpack leaves one shut', () => {
    const run = world();
    const p = run.players.me!;
    const poi = fixedPois(run.world.seed).find((q) => q.b === 0 && q.t === 'shrine')!;
    p.x = poi.x + 0.5;
    p.y = poi.y + 2.5;
    p.mats = { stone: packCap(run, p) * stackOf('stone') };
    act(run, ['me', { t: 'poi', key: `${poi.key}#chest` }]);
    expect(run.world.used[`${poi.key}#chest`]).toBeUndefined();
    p.mats = {};
    act(run, ['me', { t: 'poi', key: `${poi.key}#chest` }]);
    expect(run.world.used[`${poi.key}#chest`]).toBe(1);
    expect(p.packUp).toBe(B.pack.up);
    expect(packCap(run, p)).toBe(B.pack.base + B.pack.up);
  });
});

describe('older saves', () => {
  it('materials go to a free chest by the stone, the weapon and tools to the bar', () => {
    const run = world();
    const p = run.players.me!;
    const sword = rollItem(run, 'sword1', 0);
    run.mats = { wood0: 900, stone: 300 };
    run.axe = 1;
    delete run.flags.pack;
    delete (p as { bar?: unknown }).bar;
    delete (p as { mats?: unknown }).mats;
    delete (p as { packUp?: unknown }).packUp;
    p.eq.weapon = sword;
    ensurePack(run);
    expect(run.mats).toEqual({});
    const ks = Object.keys(run.world.store ?? {});
    expect(ks).toHaveLength(1);
    const s = run.world.store![ks[0]!]!;
    expect(s.free).toBe(1);
    expect(s.mats).toEqual({ wood0: 900, stone: 300 });
    expect(run.world.pieces[ks[0]!]?.id).toBe('chest');
    expect(p.bar[0]).toEqual({ k: 'item', it: sword });
    expect(p.eq.weapon).toBeNull();
    expect(p.bar.some((h) => BASE[h?.it.b ?? '']?.tool === 'axe')).toBe(true);
    expect(p.mats).toEqual({});
    expect(p.packUp).toBe(0);
    // only once
    run.mats = { wood0: 5 };
    ensurePack(run);
    expect(Object.keys(run.world.store!)).toHaveLength(1);
  });
});

describe('Omen Stones', () => {
  it('two in every land, on dry ground in that land, away from its lair', () => {
    for (const seed of [1, 99, 4242, 31337]) {
      const run = world(0, seed);
      const om = omenPois(seed);
      expect(om).toHaveLength(12);
      for (let b = 0; b < 6; b++) {
        const mine = om.filter((q) => q.b === b);
        expect(mine).toHaveLength(2);
        const lair = fixedPois(seed).find((q) => q.t === 'lair' && q.b === b)!;
        for (const q of mine) {
          expect(Math.abs(biomeAt(seed, q.x, q.y) - b)).toBeLessThanOrEqual(1);
          expect(waterAt(seed, q.x, q.y, biomeAt(seed, q.x, q.y))).toBeFalsy();
          expect(Math.hypot(q.x - lair.x, q.y - lair.y)).toBeGreaterThan(15);
          expect(objAt(run.world, q.x, q.y, 0)).toBe(O.omen);
        }
      }
    }
  });

  it('touching one shows that land’s lair; in an own-camps world to you and your guild', () => {
    const run = world();
    const p = run.players.me!;
    const q = omenPois(run.world.seed).find((x) => x.b === 2)!;
    expect(lairKnown(run, 'me', 2)).toBe(false);
    p.x = q.x + 0.5;
    p.y = q.y + 1.5;
    const fx = act(run, ['me', { t: 'poi', key: `${q.key}#omen` }]);
    expect(lairKnown(run, 'me', 2)).toBe(true);
    expect(lairKnown(run, 'me', 1)).toBe(false);
    expect(fx.some((f) => f.t === 'lair' && f.b === 2)).toBe(true);

    const own = world(1);
    const me = own.players.me!;
    const g2 = addPlayer(own, 'g2', 'Two', 1);
    me.x = q.x + 0.5;
    me.y = q.y + 1.5;
    act(own, ['me', { t: 'poi', key: `${q.key}#omen` }]);
    expect(lairKnown(own, 'me', 2)).toBe(true);
    expect(lairKnown(own, 'g2', 2)).toBe(false);
    g2.x = me.x;
    g2.y = me.y;
    act(own, ['me', { t: 'guild', op: 'invite', id: 'g2' }], ['g2', { t: 'guild', op: 'accept', id: 'me' }]);
    expect(lairKnown(own, 'g2', 2)).toBe(true);
  });
});
