// Crafting. Every piece of gear rolls its quality, each of its stats, and its affixes from the universe's seeded
// `craft` stream, so a saved universe always gives the same next roll.
import { B, tierSouls } from '../data/balance';
import { AFFIXES, BASE, LUCK_STEP, QUALITY, QUALITY_W } from '../data/items';
import { PIECE } from '../data/pieces';
import { RECIPE, type Recipe, type Station } from '../data/recipes';
import { modsOf, playerStats } from './mods';
import { withRng } from './rng';
import { SLOTS, type Fx, type Item, type PlayerState, type Run, type Slot } from './types';
import { unkey } from './world';

const bump = (o: Record<string, number>, k: string, n = 1): void => {
  o[k] = (o[k] ?? 0) + n;
};

/** crafting stations within five steps of the player (you can always craft by hand) */
export function stationsNear(run: Run, p: PlayerState): Set<Station> {
  const out = new Set<Station>(['hand']);
  const x0 = Math.floor(p.x);
  const y0 = Math.floor(p.y);
  for (const k in run.world.pieces) {
    const def = PIECE[run.world.pieces[k]!.id];
    if (!def?.station) continue;
    const [x, y] = unkey(k);
    if (Math.abs(x - x0) <= 5 && Math.abs(y - y0) <= 5) out.add(def.station);
  }
  return out;
}

export function recipeSouls(run: Run, r: Recipe): number {
  return Math.round(r.souls * modsOf(run).craftCost);
}

/** why this can't be crafted right now, or null when it can */
export function craftBlock(run: Run, p: PlayerState, r: Recipe, n = 1, stations?: Set<Station>): string | null {
  if (r.boss && !run.bosses[r.boss]) return 'A boss still guards this secret.';
  if (!(stations ?? stationsNear(run, p)).has(r.station)) return r.station === 'bench' ? 'Needs a Workbench nearby.' : r.station === 'forge' ? 'Needs a Forge nearby.' : r.station === 'pot' ? 'Needs an Alchemy Pot nearby.' : 'Needs a Soul Anvil nearby.';
  if (r.out.axe && run.axe >= r.out.axe) return 'You already have one as good.';
  if (r.out.pick && run.pick >= r.out.pick) return 'You already have one as good.';
  for (const m in r.cost) if ((run.mats[m] ?? 0) < r.cost[m]! * n) return 'Not enough materials.';
  if (run.souls < recipeSouls(run, r) * n) return 'Not enough souls.';
  if (r.out.gear && p.bag.length + n > bagCap(run)) return 'Your bag is full.';
  return null;
}

export function bagCap(run: Run): number {
  let chests = 0;
  for (const k in run.world.pieces) if (run.world.pieces[k]!.id === 'chest') chests++;
  return B.player.bag + 20 * Math.min(8, chests);
}

/** the finest quality this universe can make */
export const qualityCap = (run: Run): number => Math.min(QUALITY.length - 1, 3 + modsOf(run).qcap);

export function rollQuality(run: Run, luck: number, roll: number): number {
  const cap = qualityCap(run);
  const w = QUALITY_W.map((v, q) => v * Math.pow(1 + LUCK_STEP * Math.max(0, luck), q));
  let total = 0;
  for (const v of w) total += v;
  let r = roll * total;
  let q = 0;
  for (let i = 0; i < w.length; i++) {
    r -= w[i]!;
    if (r < 0) {
      q = i;
      break;
    }
    q = i;
  }
  return Math.min(cap, q);
}

export function rollItem(run: Run, baseId: string, luck: number, minQ = 0): Item {
  const base = BASE[baseId]!;
  return withRng(run, 'craft', (r) => {
    const q = Math.min(QUALITY.length - 1, Math.max(minQ, rollQuality(run, luck, r.next())));
    const rolls = base.stats.map(() => r.next());
    const pool = AFFIXES.filter((a) => !a.slots || a.slots.includes(base.slot)).filter((a) => !base.stats.some((s) => s[0] === a.stat && base.slot !== 'weapon'));
    const a: [string, number][] = [];
    for (let i = 0; i < QUALITY[q]!.aff && pool.length; i++) {
      const j = r.int(pool.length);
      a.push([pool[j]!.id, r.next()]);
      pool.splice(j, 1);
    }
    return { uid: run.nextId++, b: baseId, q, r: rolls, a, l: 0 };
  });
}

export function craft(run: Run, p: PlayerState, id: string, n: number, fx: Fx[]): boolean {
  const r = RECIPE[id];
  n = Math.max(1, Math.floor(n || 1));
  if (!r) return false;
  if (r.out.gear || r.out.axe || r.out.pick) n = 1;
  const why = craftBlock(run, p, r, n);
  if (why) {
    fx.push({ t: 'toast', msg: why, p: p.id });
    return false;
  }
  for (const m in r.cost) run.mats[m] = (run.mats[m] ?? 0) - r.cost[m]! * n;
  run.souls -= recipeSouls(run, r) * n;
  if (r.out.gear) {
    const it = rollItem(run, r.out.gear, playerStats(run, p).luck);
    p.bag.push(it);
    bump(p.stats, 'crafts');
    bump(p.stats, `craftQ${it.q}`);
    if (it.q > (p.stats.bestQ ?? 0)) p.stats.bestQ = it.q;
    const tier = BASE[it.b]!.tier;
    if (tier > (p.stats.bestTier ?? 0)) p.stats.bestTier = tier;
    if (tier > run.forge) run.forge = tier;
    const perfect = it.r.length && it.r.every((v) => v > 0.9);
    if (perfect) bump(p.stats, 'perfect');
    if (it.r.every((v) => v < 0.1)) bump(p.stats, 'worst');
    if ((p.stats.crafts ?? 0) === 1 && it.q >= 4) bump(p.stats, 'firstEpic');
    fx.push({ t: 'item', p: p.id, uid: it.uid }, { t: 'sfx', n: it.q >= 4 ? 'craftBig' : 'craft' });
  } else if (r.out.axe) {
    run.axe = r.out.axe;
    fx.push({ t: 'toast', msg: `${r.name} made. Tougher trees will fall.`, p: p.id }, { t: 'sfx', n: 'craft' });
  } else if (r.out.pick) {
    run.pick = r.out.pick;
    fx.push({ t: 'toast', msg: `${r.name} made. Better ore will break.`, p: p.id }, { t: 'sfx', n: 'craft' });
  } else if (r.out.mat) {
    run.mats[r.out.mat] = (run.mats[r.out.mat] ?? 0) + (r.out.n ?? 1) * n;
    bump(p.stats, 'brews', n);
    fx.push({ t: 'sfx', n: 'craft' });
  }
  return true;
}

export function equip(p: PlayerState, uid: number): boolean {
  const i = p.bag.findIndex((it) => it.uid === uid);
  if (i < 0) return false;
  const it = p.bag[i]!;
  const slot = BASE[it.b]?.slot;
  if (!slot) return false;
  const old = p.eq[slot];
  p.bag.splice(i, 1);
  if (old) p.bag.push(old);
  p.eq[slot] = it;
  return true;
}

export function unequip(run: Run, p: PlayerState, slot: Slot): boolean {
  const it = p.eq[slot];
  if (!it || !SLOTS.includes(slot) || p.bag.length >= bagCap(run)) return false;
  p.eq[slot] = null;
  p.bag.push(it);
  return true;
}

function salvageValue(it: Item): { shards: number; souls: number } {
  const tier = BASE[it.b]?.tier ?? 0;
  return { shards: 1 + Math.floor(tier / 2) + it.q + it.l, souls: Math.round(tierSouls(tier) * 0.2 * (1 + it.q * 0.25)) };
}

export function salvage(run: Run, p: PlayerState, uid: number): boolean {
  const i = p.bag.findIndex((it) => it.uid === uid);
  if (i < 0 || p.bag[i]!.k) return false;
  const v = salvageValue(p.bag[i]!);
  p.bag.splice(i, 1);
  run.mats.shard = (run.mats.shard ?? 0) + v.shards;
  run.souls += v.souls;
  bump(p.stats, 'salvaged');
  return true;
}

/** salvage everything unlocked in the bag at or below a quality */
export function salvageAll(run: Run, p: PlayerState, q: number): number {
  let n = 0;
  for (const it of [...p.bag]) if (!it.k && it.q <= q && salvage(run, p, it.uid)) n++;
  return n;
}

const findItem = (p: PlayerState, uid: number): Item | null => p.bag.find((it) => it.uid === uid) ?? SLOTS.map((s) => p.eq[s]).find((it) => it?.uid === uid) ?? null;

export function temperCost(run: Run, it: Item): { souls: number; shards: number } {
  const tier = BASE[it.b]?.tier ?? 0;
  return { souls: Math.round(tierSouls(tier) * B.gear.temperCost * Math.pow(1.7, it.l) * modsOf(run).craftCost), shards: 2 + it.l * 2 + tier };
}

export function temper(run: Run, p: PlayerState, uid: number, fx: Fx[]): boolean {
  const it = findItem(p, uid);
  if (!it || it.l >= B.gear.temperMax || !stationsNear(run, p).has('anvil')) return false;
  const c = temperCost(run, it);
  if (run.souls < c.souls || (run.mats.shard ?? 0) < c.shards) {
    fx.push({ t: 'toast', msg: 'Not enough souls or Soul Shards.', p: p.id });
    return false;
  }
  run.souls -= c.souls;
  run.mats.shard = (run.mats.shard ?? 0) - c.shards;
  it.l++;
  bump(p.stats, 'tempers');
  if (it.l > (p.stats.bestTemper ?? 0)) p.stats.bestTemper = it.l;
  fx.push({ t: 'sfx', n: 'temper' });
  return true;
}

export function rerollCost(run: Run, it: Item): { souls: number; shards: number } {
  const tier = BASE[it.b]?.tier ?? 0;
  return { souls: Math.round(tierSouls(tier) * B.gear.rerollCost * modsOf(run).craftCost), shards: 3 + tier * 2 };
}

/** roll a piece again: same base and temper, new quality, stats and affixes */
export function reroll(run: Run, p: PlayerState, uid: number, fx: Fx[]): boolean {
  const it = findItem(p, uid);
  if (!it || !stationsNear(run, p).has('anvil')) return false;
  const c = rerollCost(run, it);
  if (run.souls < c.souls || (run.mats.shard ?? 0) < c.shards) {
    fx.push({ t: 'toast', msg: 'Not enough souls or Soul Shards.', p: p.id });
    return false;
  }
  run.souls -= c.souls;
  run.mats.shard = (run.mats.shard ?? 0) - c.shards;
  const fresh = rollItem(run, it.b, playerStats(run, p).luck);
  it.q = fresh.q;
  it.r = fresh.r;
  it.a = fresh.a;
  bump(p.stats, 'rerolls');
  bump(p.stats, `craftQ${it.q}`);
  if (it.q > (p.stats.bestQ ?? 0)) p.stats.bestQ = it.q;
  fx.push({ t: 'item', p: p.id, uid: it.uid }, { t: 'sfx', n: it.q >= 4 ? 'craftBig' : 'craft' });
  return true;
}
