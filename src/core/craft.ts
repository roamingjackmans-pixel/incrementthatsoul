// Crafting. Every piece of gear rolls its quality, each of its stats, and its affixes from the universe's seeded
// `craft` stream, so a saved universe always gives the same next roll.
import { B, tierSouls } from '../data/balance';
import { AFFIXES, BASE, LUCK_STEP, QUALITY, QUALITY_W } from '../data/items';
import { PIECE } from '../data/pieces';
import { RECIPE, recipeMats, type Recipe, type Station } from '../data/recipes';
import { econOf, isSplit, knowsRecipe, mayUse, pay } from './camp';
import { BAR, canSpend, ensurePlayer, gain, matSlots, packAfter, packCap, packFree, packUsed, spend, toolItem } from './pack';
import { itemLevel } from './level';
import { modsOf, playerStats } from './mods';
import { priceFloor } from './price';
import { withRng } from './rng';
import { SLOTS, type Fx, type Item, type PlayerState, type Run, type Slot } from './types';
import { unkey } from './world';

const bump = (o: Record<string, number>, k: string, n = 1): void => {
  o[k] = (o[k] ?? 0) + n;
};

/** crafting stations within five steps of the player that they may use (in an own-camps world: ones they or their
 *  guild built). You can always craft by hand. */
export function stationsNear(run: Run, p: PlayerState): Set<Station> {
  const out = new Set<Station>(['hand']);
  const x0 = Math.floor(p.x);
  const y0 = Math.floor(p.y);
  for (const k in run.world.pieces) {
    const pc = run.world.pieces[k]!;
    const def = PIECE[pc.id];
    if (!def?.station || !mayUse(run, p.id, pc)) continue;
    const [x, y] = unkey(k);
    if (Math.abs(x - x0) <= 5 && Math.abs(y - y0) <= 5) out.add(def.station);
  }
  return out;
}

/** the land a recipe belongs to (a tool of tier k is made from land k-1's materials) */
export const recipeLand = (r: Recipe): number => (r.group === 'Tools' ? r.tier - 1 : r.tier);

/** what a recipe really costs in souls: its listed price times B.cost.souls (less your crafting discount), or some
 *  minutes of your income if that is more (src/core/price.ts) */
export function recipeSouls(run: Run, r: Recipe, who?: string | null): number {
  const w = B.cost.group[r.group] ?? 1;
  const floor = r.souls > 0 || r.group !== 'Food' ? priceFloor(run, who, recipeLand(r), w, B.cost.capGroup[r.group] ?? w) : 0;
  // your crafting discount (Path of Craft, the Echo tree) is off the listed price; the minutes of income stand whatever
  // the build
  return Math.round(Math.max(r.souls * B.cost.souls * modsOf(run, econOf(run, who)).craftCost, floor) * shareOf(run, r));
}
/** gear and tools are made for one person, but a shared camp's purse pays for everyone's: with more players online
 *  each piece costs that much less (B.cost.share). An own-camps world pays from each camp's own purse. */
export function shareOf(run: Run, r: Recipe): number {
  if (!(r.out.gear || r.out.axe || r.out.pick) || isSplit(run)) return 1;
  let n = 0;
  for (const id in run.players) if (run.players[id]!.on) n++;
  return B.cost.share[Math.max(1, Math.min(B.cost.share.length, n)) - 1]!;
}
/** what the anvil asks for a piece of gear: a share of crafting it again (B.cost.temper / reroll) */
function anvilSouls(run: Run, it: Item, who: string | null | undefined, share: number, base: number): number {
  const r = RECIPE[it.b];
  const floor = r ? priceFloor(run, who, recipeLand(r), (B.cost.group[r.group] ?? 1) * share) : 0;
  return Math.max(base * B.cost.souls * modsOf(run, econOf(run, who)).craftCost, floor);
}

/** the materials a recipe really takes (its listed cost times B.cost.mats) */
export function recipeCost(_run: Run, r: Recipe, _who?: string | null): Record<string, number> {
  return recipeMats(r);
}
export function scaleMats(cost: Record<string, number> | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  for (const m in cost ?? {}) out[m] = Math.ceil(cost![m]! * B.cost.mats);
  return out;
}

/** why this can't be crafted right now, or null when it can */
export function craftBlock(run: Run, p: PlayerState, r: Recipe, n = 1, stations?: Set<Station>): string | null {
  if (r.boss && !run.bosses[r.boss]) return 'A boss still guards this secret.';
  if (!knowsRecipe(run, p.id, r.id)) return 'You have not found what this needs yet.';
  const ec = econOf(run, p.id);
  if (!(stations ?? stationsNear(run, p)).has(r.station)) return r.station === 'bench' ? 'Needs a Workbench nearby.' : r.station === 'forge' ? 'Needs a Forge nearby.' : r.station === 'pot' ? 'Needs an Alchemy Pot nearby.' : 'Needs a Soul Anvil nearby.';
  // materials come from the backpack and storage chests nearby
  if (!canSpend(run, p, recipeCost(run, r, p.id), n)) return 'Not enough materials.';
  if (ec.souls < recipeSouls(run, r, p.id) * n) return 'Not enough souls.';
  if (!roomAfter(run, p, r, n)) return 'Your backpack is full.';
  return null;
}

/** will what comes out fit, once what goes in has left the backpack? */
function roomAfter(run: Run, p: PlayerState, r: Recipe, n: number): boolean {
  ensurePlayer(run, p);
  const sim = packAfter(run, p, recipeCost(run, r, p.id), n);
  const cap = Math.max(packCap(run, p), packUsed(run, p));
  if (r.out.gear || r.out.axe || r.out.pick) {
    if ((r.out.axe || r.out.pick || BASE[r.out.gear!]?.slot === 'weapon') && p.bar.includes(null)) return true;
    return p.bag.length + 1 + matSlots(sim) <= packCap(run, p);
  }
  if (r.out.mat) {
    sim[r.out.mat] = (sim[r.out.mat] ?? 0) + (r.out.n ?? 1) * n;
    return p.bag.length + matSlots(sim) <= cap;
  }
  return true;
}

/** backpack room for gear (kept for older callers: the player's backpack size) */
export function bagCap(run: Run, who?: string | null): number {
  const p = run.players[who ?? 'me'];
  return p ? packCap(run, p) : B.pack.base;
}

/** the finest quality this camp can make */
export const qualityCap = (run: Run, who?: string | null): number => Math.min(QUALITY.length - 1, 3 + modsOf(run, econOf(run, who)).qcap);

export function rollQuality(run: Run, luck: number, roll: number, who?: string | null): number {
  const cap = qualityCap(run, who);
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

/** lower a dropped item's quality (losing the affixes that quality gave) until it is at most level `max` */
export function fitLevel(it: Item, max: number): Item {
  const over = itemLevel(it) - max;
  if (over > 0) {
    it.q = Math.max(0, it.q - over);
    it.a = it.a.slice(0, QUALITY[it.q]!.aff);
  }
  return it;
}

export function rollItem(run: Run, baseId: string, luck: number, minQ = 0, who?: string | null): Item {
  const base = BASE[baseId]!;
  return withRng(run, 'craft', (r) => {
    const q = Math.min(QUALITY.length - 1, Math.max(minQ, rollQuality(run, luck, r.next(), who)));
    const rolls = base.stats.map(() => r.next());
    const pool = AFFIXES.filter((a) => !a.slots || a.slots.includes(base.slot as Slot)).filter((a) => !base.stats.some((s) => s[0] === a.stat && base.slot !== 'weapon'));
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
  const ec = econOf(run, p.id);
  if (!pay(ec, recipeSouls(run, r, p.id) * n)) return false;
  spend(run, p, recipeCost(run, r, p.id), n);
  if (r.out.gear) {
    const it = rollItem(run, r.out.gear, playerStats(run, p).luck, 0, p.id);
    // a new weapon goes straight onto a free hand-bar slot if there is one
    const free = BASE[it.b]?.slot === 'weapon' ? p.bar.indexOf(null) : -1;
    if (free >= 0) p.bar[free] = { k: 'item', it };
    else p.bag.push(it);
    bump(p.stats, 'crafts');
    bump(p.stats, `craftQ${it.q}`);
    if (it.q > (p.stats.bestQ ?? 0)) p.stats.bestQ = it.q;
    const tier = BASE[it.b]!.tier;
    if (tier > (p.stats.bestTier ?? 0)) p.stats.bestTier = tier;
    if (tier > ec.forge) ec.forge = tier;
    const perfect = it.r.length && it.r.every((v) => v > 0.9);
    if (perfect) bump(p.stats, 'perfect');
    if (it.r.every((v) => v < 0.1)) bump(p.stats, 'worst');
    if ((p.stats.crafts ?? 0) === 1 && it.q >= 4) bump(p.stats, 'firstEpic');
    fx.push({ t: 'item', p: p.id, uid: it.uid }, { t: 'sfx', n: it.q >= 4 ? 'craftBig' : 'craft' });
  } else if (r.out.axe || r.out.pick) {
    // a tool is the maker's own: it goes on a free hand-bar slot (else the backpack); the camp remembers its best tier
    const tool = r.out.axe ? 'axe' : 'pick';
    const k = (r.out.axe ?? r.out.pick)!;
    if (k > ec[tool]) ec[tool] = k;
    const it = toolItem(run, tool, k);
    const free = p.bar.indexOf(null);
    if (free >= 0) p.bar[free] = { k: 'item', it };
    else p.bag.push(it);
    fx.push({ t: 'toast', msg: `${r.name} made. ${tool === 'axe' ? 'Tougher trees will fall.' : 'Better ore will break.'}`, p: p.id }, { t: 'sfx', n: 'craft' });
  } else if (r.out.mat) {
    gain(run, p, r.out.mat, (r.out.n ?? 1) * n, fx);
    bump(p.stats, 'brews', n);
    fx.push({ t: 'sfx', n: 'craft' });
  }
  return true;
}

/** wear a piece from the backpack. A weapon goes onto the hand bar instead: into the slot in hand (unless a tool is
 *  there), else the first free slot, else the slot in hand. */
export function equip(p: PlayerState, uid: number): boolean {
  const i = p.bag.findIndex((it) => it.uid === uid);
  if (i < 0) return false;
  const it = p.bag[i]!;
  const slot = BASE[it.b]?.slot;
  if (!slot) return false;
  if ((slot === 'weapon' || slot === 'tool') && Array.isArray(p.bar)) {
    // into the slot in hand (what was there goes back into the backpack)
    const at = p.hand;
    const old = p.bar[at] ?? null;
    p.bag.splice(i, 1);
    if (old) p.bag.push(old.it);
    p.bar[at] = { k: 'item', it };
    return true;
  }
  if (slot === 'tool') return false;
  const old = p.eq[slot];
  p.bag.splice(i, 1);
  if (old) p.bag.push(old);
  p.eq[slot] = it;
  return true;
}

export function unequip(run: Run, p: PlayerState, slot: Slot): boolean {
  if (slot === 'weapon' && Array.isArray(p.bar)) {
    // the weapon in hand goes back into the backpack
    const h = p.bar[p.hand];
    if (h?.k !== 'item' || packFree(run, p) < 1) return false;
    p.bag.push(h.it);
    p.bar[p.hand] = null;
    return true;
  }
  const it = p.eq[slot];
  if (!it || !SLOTS.includes(slot) || packFree(run, p) < 1) return false;
  p.eq[slot] = null;
  p.bag.push(it);
  return true;
}

function salvageValue(it: Item): { shards: number; souls: number } {
  const tier = BASE[it.b]?.tier ?? 0;
  // a tool gives back shards by its tier and a quarter of its souls
  if (BASE[it.b]?.tool) return { shards: tier, souls: Math.round((RECIPE[it.b]?.souls ?? 0) * B.cost.souls * 0.25) };
  return { shards: 1 + Math.floor(tier / 2) + it.q + it.l, souls: Math.round(tierSouls(tier) * 0.2 * (1 + it.q * 0.25)) };
}

export function salvage(run: Run, p: PlayerState, uid: number): boolean {
  const i = p.bag.findIndex((it) => it.uid === uid);
  if (i < 0 || p.bag[i]!.k) return false;
  const v = salvageValue(p.bag[i]!);
  p.bag.splice(i, 1);
  const ec = econOf(run, p.id);
  gain(run, p, 'shard', v.shards);
  ec.souls += v.souls;
  bump(p.stats, 'salvaged');
  return true;
}

/** salvage everything unlocked in the bag at or below a quality */
export function salvageAll(run: Run, p: PlayerState, q: number): number {
  let n = 0;
  // (tools are never salvaged in bulk: only one at a time, on purpose)
  for (const it of [...p.bag]) if (!it.k && it.q <= q && !BASE[it.b]?.tool && salvage(run, p, it.uid)) n++;
  return n;
}

const findItem = (p: PlayerState, uid: number): Item | null =>
  p.bag.find((it) => it.uid === uid) ?? SLOTS.map((s) => p.eq[s]).find((it) => it?.uid === uid) ?? (p.bar ?? []).map((h) => (h?.k === 'item' ? h.it : null)).find((it) => it?.uid === uid) ?? null;

export function temperCost(run: Run, it: Item, who?: string | null): { souls: number; shards: number } {
  const tier = BASE[it.b]?.tier ?? 0;
  return { souls: Math.round(anvilSouls(run, it, who, B.cost.temper, tierSouls(tier) * B.gear.temperCost) * Math.pow(1.7, it.l)), shards: Math.ceil((2 + it.l * 2 + tier) * B.cost.mats) };
}

export function temper(run: Run, p: PlayerState, uid: number, fx: Fx[]): boolean {
  const it = findItem(p, uid);
  if (!it || BASE[it.b]?.tool || it.l >= B.gear.temperMax || !stationsNear(run, p).has('anvil')) return false;
  const c = temperCost(run, it, p.id);
  const ec = econOf(run, p.id);
  if (!canSpend(run, p, { shard: c.shards }) || !pay(ec, c.souls)) {
    fx.push({ t: 'toast', msg: 'Not enough souls or Soul Shards.', p: p.id });
    return false;
  }
  spend(run, p, { shard: c.shards });
  it.l++;
  bump(p.stats, 'tempers');
  if (it.l > (p.stats.bestTemper ?? 0)) p.stats.bestTemper = it.l;
  fx.push({ t: 'sfx', n: 'temper' });
  return true;
}

export function rerollCost(run: Run, it: Item, who?: string | null): { souls: number; shards: number } {
  const tier = BASE[it.b]?.tier ?? 0;
  return { souls: Math.round(anvilSouls(run, it, who, B.cost.reroll, tierSouls(tier) * B.gear.rerollCost)), shards: Math.ceil((3 + tier * 2) * B.cost.mats) };
}

/** roll a piece again: same base and temper, new quality, stats and affixes */
export function reroll(run: Run, p: PlayerState, uid: number, fx: Fx[]): boolean {
  const it = findItem(p, uid);
  if (!it || BASE[it.b]?.tool || !stationsNear(run, p).has('anvil')) return false;
  const c = rerollCost(run, it, p.id);
  const ec = econOf(run, p.id);
  if (!canSpend(run, p, { shard: c.shards }) || !pay(ec, c.souls)) {
    fx.push({ t: 'toast', msg: 'Not enough souls or Soul Shards.', p: p.id });
    return false;
  }
  spend(run, p, { shard: c.shards });
  const fresh = rollItem(run, it.b, playerStats(run, p).luck, 0, p.id);
  it.q = fresh.q;
  it.r = fresh.r;
  it.a = fresh.a;
  bump(p.stats, 'rerolls');
  bump(p.stats, `craftQ${it.q}`);
  if (it.q > (p.stats.bestQ ?? 0)) p.stats.bestQ = it.q;
  fx.push({ t: 'item', p: p.id, uid: it.uid }, { t: 'sfx', n: it.q >= 4 ? 'craftBig' : 'craft' });
  return true;
}
