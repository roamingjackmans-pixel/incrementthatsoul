// The hand bar, the backpack and storage chests.
//
// Hand bar: 8 slots (keys 1-8). A slot holds an item: a weapon, an axe or a pickaxe. Tools are items each player makes
// (as many as they like) and can salvage; econ.axe / econ.pick only remember the best tier the camp has made. Only the
// held slot counts: its weapon fights, its tool gathers. Armour, off-hand, trinket and charm are worn and always count.
//
// Backpack: every player carries gear (one slot each) and materials (one slot per stack) in B.pack.base slots plus
// what treasure chests added. A full backpack picks nothing up.
//
// Storage chests: built pieces (PieceDef.store) holding B.pack.chest[tier] slots, in Run.world.store by tile key.
// Crafting and building draw from the backpack first, then from chests within B.pack.reach tiles that the player may
// use (their own or their guild's in an own-camps world; any in a shared world).
import { B } from '../data/balance';
import { BASE } from '../data/items';
import { PIECE } from '../data/pieces';
import { HOST, econOf, heldOf, mayUse, stoneList } from './camp';
import type { Econ, Fx, Hand, Item, PlayerState, Run, Store } from './types';
import { genAt, key, objAt, unkey } from './world';

export const BAR = 8;

// ------------------------------------------------------------------ stacks and slots

const STACK = Object.entries(B.pack.stack).filter(([k]) => k !== 'def').sort((a, b) => b[0].length - a[0].length);
/** how many of a material one slot holds */
export function stackOf(id: string): number {
  for (const [k, v] of STACK) if (id.startsWith(k)) return v;
  return B.pack.stack.def;
}

/** slots a set of materials takes */
export function matSlots(mats: Record<string, number>): number {
  let n = 0;
  for (const m in mats) if ((mats[m] ?? 0) > 0) n += Math.ceil(mats[m]! / stackOf(m));
  return n;
}

// ------------------------------------------------------------------ players: the bar and the backpack

/** give an older (or brand-new) player everything this needs: a hand bar (their weapon and tools on it), a backpack */
export function ensurePlayer(run: Run, p: PlayerState): void {
  if (!p.mats) p.mats = {};
  if (p.packUp === undefined) p.packUp = 0;
  if (!Array.isArray(p.bar)) {
    p.bar = Array.from({ length: BAR }, () => null);
    p.hand = 0;
    const w = p.eq?.weapon;
    if (w) {
      p.bar[0] = { k: 'item', it: w };
      p.eq.weapon = null;
    }
    const ec = econOf(run, p.id);
    giveTools(run, p, ec.axe, ec.pick);
  }
  while (p.bar.length < BAR) p.bar.push(null);
  // older saves: a tool slot meant "the camp's best axe / pickaxe"; now it is an axe or pickaxe of that tier
  for (let i = 0; i < p.bar.length; i++) {
    const old = p.bar[i] as unknown as { k?: string; tool?: 'axe' | 'pick' } | null;
    if (old?.k !== 'tool') continue;
    const tier = old.tool === 'axe' || old.tool === 'pick' ? econOf(run, p.id)[old.tool] : 0;
    p.bar[i] = tier > 0 ? { k: 'item', it: toolItem(run, old.tool!, tier) } : null;
  }
  if (!(p.hand >= 0 && p.hand < BAR)) p.hand = 0;
}

/** a new axe or pickaxe of a tier */
export function toolItem(run: Run, tool: 'axe' | 'pick', tier: number): Item {
  return { uid: run.nextId++, b: `${tool}_${Math.max(1, Math.min(6, Math.floor(tier)))}`, q: 1, r: [], a: [], l: 0 };
}
/** what goes on the hand bar: weapons and tools */
export const handable = (it: Item): boolean => BASE[it.b]?.slot === 'weapon' || BASE[it.b]?.slot === 'tool';
/** the best axe / pickaxe a player carries, on the bar or in the backpack (0 = none) */
export function bestTool(p: PlayerState, tool: 'axe' | 'pick'): number {
  let n = 0;
  const see = (it: Item | null | undefined): void => {
    const b = it ? BASE[it.b] : undefined;
    if (b?.tool === tool && b.tier > n) n = b.tier;
  };
  for (const h of p.bar ?? []) see(h?.it);
  for (const it of p.bag ?? []) see(it);
  return n;
}
/** give a player an axe and a pickaxe of these tiers (a starting gift), unless they carry one as good */
export function giveTools(run: Run, p: PlayerState, axe: number, pick: number): void {
  giveTool(run, p, 'axe', axe);
  giveTool(run, p, 'pick', pick);
}
export function giveTool(run: Run, p: PlayerState, tool: 'axe' | 'pick', tier: number): boolean {
  if (!Array.isArray(p.bar) || !(tier > 0) || bestTool(p, tool) >= tier) return false;
  const it = toolItem(run, tool, tier);
  const i = p.bar.indexOf(null);
  if (i >= 0) p.bar[i] = { k: 'item', it };
  else p.bag.push(it);
  return true;
}

/** what is in the hand right now */
export function held(p: PlayerState): Hand | null {
  if (!Array.isArray(p.bar)) return p.eq?.weapon ? { k: 'item', it: p.eq.weapon } : null;
  return p.bar[p.hand] ?? null;
}
/** the weapon in hand, or null (fists) */
export function heldWeapon(p: PlayerState): Item | null {
  const h = held(p);
  return h?.k === 'item' && BASE[h.it.b]?.slot === 'weapon' ? h.it : null;
}
/** the axe / pickaxe tier in hand (0 = bare hands) */
export function heldTool(_run: Run, p: PlayerState, tool: 'axe' | 'pick'): number {
  const b = BASE[held(p)?.it.b ?? ''];
  return b?.tool === tool ? b.tier : 0;
}

export const packCap = (_run: Run, p: PlayerState): number => B.pack.base + (p.packUp ?? 0);
export const packUsed = (_run: Run, p: PlayerState): number => p.bag.length + matSlots(p.mats ?? {});
export const packFree = (run: Run, p: PlayerState): number => packCap(run, p) - packUsed(run, p);

/** how many of a material still fit in a set of stacks with `free` empty slots */
function fits(mats: Record<string, number>, free: number, id: string): number {
  const st = stackOf(id);
  const have = mats[id] ?? 0;
  const topUp = have > 0 ? Math.ceil(have / st) * st - have : 0;
  return topUp + Math.max(0, free) * st;
}

/** how many of a material the backpack can still take */
export const fitCount = (run: Run, p: PlayerState, id: string): number => fits(p.mats ?? {}, packFree(run, p), id);
export const canCarry = (run: Run, p: PlayerState, id: string, n: number): boolean => fitCount(run, p, id) >= n;

/** say (now and then) that the backpack is full */
export function nagFull(run: Run, p: PlayerState, fx?: Fx[]): void {
  if (!fx || run.t - (run.flags[`full_${p.id}`] ?? -99) < B.pack.nag) return;
  run.flags[`full_${p.id}`] = run.t;
  fx.push({ t: 'toast', msg: 'Your backpack is full. Put things in a chest at home.', p: p.id }, { t: 'sfx', n: 'clank' });
}

/** pick up n of a material: as much as fits (the rest is left behind); returns how many */
export function gain(run: Run, p: PlayerState, id: string, n: number, fx?: Fx[]): number {
  if (!(n > 0)) return 0;
  ensurePlayer(run, p);
  const k = Math.min(n, fitCount(run, p, id));
  if (k > 0) {
    p.mats[id] = (p.mats[id] ?? 0) + k;
    heldOf(econOf(run, p.id))[id] = 1;
  }
  if (k < n) nagFull(run, p, fx);
  return k;
}

/** can the backpack take this gear and these materials all at once? */
export function roomFor(run: Run, p: PlayerState, mats: Record<string, number>, items = 0): boolean {
  const sim = { ...(p.mats ?? {}) };
  for (const m in mats) sim[m] = (sim[m] ?? 0) + mats[m]!;
  const after = p.bag.length + items + matSlots(sim);
  // an over-full backpack (from an older save) can still top up the stacks it has
  return after <= packCap(run, p) || after <= packUsed(run, p);
}

// ------------------------------------------------------------------ storage chests

export function storeOf(run: Run, k: string): Store {
  const all = (run.world.store ??= {});
  return (all[k] ??= { mats: {}, items: [] });
}
export function storeCap(run: Run, k: string): number {
  const pc = run.world.pieces[k];
  const def = pc ? PIECE[pc.id] : undefined;
  if (run.world.store?.[k]?.free) return Infinity;
  return def?.store !== undefined ? (B.pack.chest[def.store] ?? 0) : 0;
}
export const storeUsed = (run: Run, k: string): number => {
  const s = run.world.store?.[k];
  return s ? s.items.length + matSlots(s.mats) : 0;
};

/** storage chests this player may use within reach, nearest first */
export function chestsNear(run: Run, p: PlayerState, reach = B.pack.reach): string[] {
  const out: [number, string][] = [];
  for (const k in run.world.pieces) {
    const pc = run.world.pieces[k]!;
    if (PIECE[pc.id]?.store === undefined || !mayUse(run, p.id, pc)) continue;
    const [x, y] = unkey(k);
    const d = Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y);
    if (d <= reach) out.push([d, k]);
  }
  return out.sort((a, b) => a[0] - b[0]).map((x) => x[1]);
}

/** a material on hand: the backpack plus every usable storage chest within reach */
export function haveMat(run: Run, p: PlayerState, id: string): number {
  let n = p.mats?.[id] ?? 0;
  for (const k of chestsNear(run, p)) n += run.world.store?.[k]?.mats[id] ?? 0;
  return n;
}

/** everything of a material a player can call theirs anywhere: the backpack and every chest they may use */
export function matTotal(run: Run, who: string | null | undefined, id: string): number {
  const p = run.players[who ?? HOST];
  let n = p?.mats?.[id] ?? 0;
  for (const k in run.world.store ?? {}) {
    const pc = run.world.pieces[k];
    if (pc && mayUse(run, who ?? HOST, pc)) n += run.world.store![k]!.mats[id] ?? 0;
  }
  return n;
}

/** is there enough of everything (times n) on hand? */
export function canSpend(run: Run, p: PlayerState, cost: Record<string, number> | undefined, n = 1): boolean {
  for (const m in cost ?? {}) if (haveMat(run, p, m) < cost![m]! * n) return false;
  return true;
}

/** the backpack's materials after paying a cost (what the backpack itself would give up) */
export function packAfter(run: Run, p: PlayerState, cost: Record<string, number> | undefined, n = 1): Record<string, number> {
  const sim = { ...(p.mats ?? {}) };
  for (const m in cost ?? {}) sim[m] = Math.max(0, (sim[m] ?? 0) - cost![m]! * n);
  return sim;
}

/** pay a cost from the backpack first, then from nearby chests (nothing is taken unless all of it is there) */
export function spend(run: Run, p: PlayerState, cost: Record<string, number> | undefined, n = 1): boolean {
  if (!canSpend(run, p, cost, n)) return false;
  const near = chestsNear(run, p);
  for (const m in cost ?? {}) {
    let need = cost![m]! * n;
    const a = Math.min(need, p.mats[m] ?? 0);
    if (a > 0) p.mats[m] = (p.mats[m] ?? 0) - a;
    need -= a;
    for (const k of near) {
      if (need <= 0) break;
      const s = run.world.store![k]!;
      const b = Math.min(need, s.mats[m] ?? 0);
      if (b > 0) s.mats[m] = (s.mats[m] ?? 0) - b;
      need -= b;
    }
    if (!(p.mats[m]! > 0)) delete p.mats[m];
    for (const k of near) if (run.world.store?.[k] && !((run.world.store[k]!.mats[m] ?? 0) > 0)) delete run.world.store[k]!.mats[m];
  }
  return true;
}

const reachChest = (run: Run, p: PlayerState, x: number, y: number): string | null => {
  const k = key(Math.floor(x), Math.floor(y));
  const pc = run.world.pieces[k];
  if (!pc || PIECE[pc.id]?.store === undefined) return null;
  if (Math.hypot(Math.floor(x) + 0.5 - p.x, Math.floor(y) + 0.5 - p.y) > B.pack.reach) return null;
  if (!mayUse(run, p.id, pc)) return null;
  return k;
};

/** the store intent: put n of a material (all of it without n), one item, or everything that fits */
export function storeIn(run: Run, p: PlayerState, x: number, y: number, o: { m?: string; n?: number; uid?: number; all?: 1; stack?: 1 }, fx: Fx[]): boolean {
  ensurePlayer(run, p);
  const k = reachChest(run, p, x, y);
  if (!k) return false;
  const s = storeOf(run, k);
  const cap = storeCap(run, k);
  const free = (): number => cap - storeUsed(run, k);
  const putMat = (m: string, n: number): number => {
    const c = Math.min(n, p.mats[m] ?? 0, fits(s.mats, free(), m));
    if (c <= 0) return 0;
    s.mats[m] = (s.mats[m] ?? 0) + c;
    p.mats[m] = (p.mats[m] ?? 0) - c;
    if (!(p.mats[m]! > 0)) delete p.mats[m];
    return c;
  };
  const putItem = (uid: number): boolean => {
    const i = p.bag.findIndex((it) => it.uid === uid);
    if (i < 0 || free() < 1) return false;
    s.items.push(p.bag.splice(i, 1)[0]!);
    return true;
  };
  let moved = 0;
  if (o.stack) {
    // only what the chest already holds: materials it has a stack of, gear of a kind already in it (never locked)
    for (const m of Object.keys(p.mats)) if ((s.mats[m] ?? 0) > 0) moved += putMat(m, Infinity);
    const kinds = new Set(s.items.map((it) => it.b));
    for (const it of [...p.bag]) if (!it.k && kinds.has(it.b) && putItem(it.uid)) moved++;
    if (!moved) {
      fx.push({ t: 'toast', msg: storeUsed(run, k) >= cap ? 'That chest is full.' : 'You carry nothing this chest already holds.', p: p.id });
      return false;
    }
  } else if (o.all) {
    for (const m of Object.keys(p.mats)) moved += putMat(m, Infinity);
    for (const it of [...p.bag]) if (putItem(it.uid)) moved++;
  } else if (typeof o.m === 'string') moved = putMat(o.m, o.n !== undefined && o.n > 0 ? Math.floor(o.n) : Infinity);
  else if (o.uid !== undefined) moved = putItem(o.uid) ? 1 : 0;
  if (!moved) fx.push({ t: 'toast', msg: 'That chest is full.', p: p.id });
  else fx.push({ t: 'sfx', n: 'chest' });
  return moved > 0;
}

/** the take intent: n of a material (all that fits without n), one item, or everything that fits */
export function takeOut(run: Run, p: PlayerState, x: number, y: number, o: { m?: string; n?: number; uid?: number }, fx: Fx[]): boolean {
  ensurePlayer(run, p);
  const k = reachChest(run, p, x, y);
  if (!k) return false;
  const s = storeOf(run, k);
  const takeMat = (m: string, n: number): number => {
    const c = Math.min(n, s.mats[m] ?? 0, fitCount(run, p, m));
    if (c <= 0) return 0;
    s.mats[m] = (s.mats[m] ?? 0) - c;
    if (!(s.mats[m]! > 0)) delete s.mats[m];
    p.mats[m] = (p.mats[m] ?? 0) + c;
    heldOf(econOf(run, p.id))[m] = 1;
    return c;
  };
  const takeItem = (uid: number): boolean => {
    const i = s.items.findIndex((it) => it.uid === uid);
    if (i < 0 || packFree(run, p) < 1) return false;
    p.bag.push(s.items.splice(i, 1)[0]!);
    return true;
  };
  let moved = 0;
  if (typeof o.m === 'string') moved = takeMat(o.m, o.n !== undefined && o.n > 0 ? Math.floor(o.n) : Infinity);
  else if (o.uid !== undefined) moved = takeItem(o.uid) ? 1 : 0;
  else {
    for (const m of Object.keys(s.mats)) moved += takeMat(m, Infinity);
    for (const it of [...s.items]) if (takeItem(it.uid)) moved++;
  }
  if (!moved) nagFull(run, p, fx);
  else fx.push({ t: 'sfx', n: 'chest' });
  return moved > 0;
}

// ------------------------------------------------------------------ the hand bar

/** the bar intent: put a backpack weapon or tool (or one already on the bar) into slot i; without one, empty slot i */
export function barPut(run: Run, p: PlayerState, i: number, o: { uid?: number }, fx: Fx[]): boolean {
  ensurePlayer(run, p);
  i = Math.floor(i);
  if (!(i >= 0 && i < BAR)) return false;
  const old = p.bar[i] ?? null;
  if (o.uid !== undefined) {
    const j = p.bar.findIndex((h) => h?.k === 'item' && h.it.uid === o.uid);
    if (j >= 0) {
      // already on the bar: swap the two slots
      const moving = p.bar[j]!;
      p.bar[j] = old;
      p.bar[i] = moving;
      return true;
    }
    const b = p.bag.findIndex((it) => it.uid === o.uid);
    if (b < 0 || !handable(p.bag[b]!)) return false;
    const it = p.bag.splice(b, 1)[0]!;
    if (old) p.bag.push(old.it);
    p.bar[i] = { k: 'item', it };
    return true;
  }
  if (!old) return false;
  if (packFree(run, p) < 1) return nagFull(run, p, fx), false;
  p.bag.push(old.it);
  p.bar[i] = null;
  return true;
}

// ------------------------------------------------------------------ older saves

/** move what older saves kept in the shared / camp material stores into a storage chest by that camp's stone (with no
 *  slot limit), and give every player a bar and backpack. Runs once per world (run.flags.pack). */
export function ensurePack(run: Run): void {
  for (const id in run.players) ensurePlayer(run, run.players[id]!);
  if (run.flags.pack) return;
  run.flags.pack = 1;
  run.world.store ??= {};
  for (const st of stoneList(run)) {
    const ec: Econ = st.ec;
    heldOf(ec);
    const mats: Record<string, number> = {};
    for (const m in ec.mats) if ((ec.mats[m] ?? 0) > 0) mats[m] = ec.mats[m]!;
    ec.mats = {};
    if (!Object.keys(mats).length) continue;
    const k = freeTile(run, st.x, st.y);
    if (!k) continue;
    run.world.pieces[k] = { id: 'chest', hp: PIECE.chest!.hp, o: st.id };
    run.world.store[k] = { mats, items: [], free: 1 };
    run.world.rev++;
  }
}

function freeTile(run: Run, cx: number, cy: number): string | null {
  for (let r = 4; r <= 10; r++)
    for (let a = 0; a < 16; a++) {
      const x = Math.floor(cx + Math.cos((a / 16) * 6.283 + 0.4) * r);
      const y = Math.floor(cy + Math.sin((a / 16) * 6.283 + 0.4) * r);
      const k = key(x, y);
      if (run.world.pieces[k] || objAt(run.world, x, y, run.t) || genAt(run.world.seed, x, y).g === 1) continue;
      if (stoneList(run).some((s) => Math.hypot(x + 0.5 - s.x, y + 0.5 - s.y) < 3.2)) continue;
      return k;
    }
  return null;
}
