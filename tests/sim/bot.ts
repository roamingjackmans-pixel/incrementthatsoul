// A fast campaign bot for `npm run balance`. It plays the Soulstone economy over whole campaigns on one difficulty
// with the game's own functions (sps, strikePower, genCost, buyGen, buyUpgrade, buyPath, choosePact, echoGain, flee,
// startUniverse, buyEcho, craft, temper, reroll...), so every number it reports is the game's number.
//
// What it abstracts (a person does these by hand): walking, fighting and gathering. Fights are a kill rate worked out
// from the bot's real gear and the real enemy numbers (enemyHp, enemyDmg, enemySouls); a land is farmed once the
// bot's gear can kill its creatures quickly and survive their hits, and a land's boss falls once the bot can kill it
// inside two minutes without being two-shot. Materials for crafting are assumed gathered (souls are still paid).
import { checkAchievements } from '../../src/core/achievements';
import { buyEcho, echoCost, echoGain, echoOpen, flee, newProfile, recordWin, startUniverse, type FleeHow } from '../../src/core/ascend';
import { pieceCost } from '../../src/core/build';
import { landsOpen } from '../../src/core/price';
import { craft, qualityCap, recipeCost, recipeSouls, reroll, rerollCost, temper, temperCost } from '../../src/core/craft';
import { buyGen, buyPath, buyUpgrade, choosePact, genCost, pactReady, pathCost, sps, strikePower, upCost, upgradeUnlocked, addSouls } from '../../src/core/economy';
import { itemPower, modsOf, pathRank, playerStats, teamGear } from '../../src/core/mods';
import { heldWeapon } from '../../src/core/pack';
import { cannonNeed, enemyDmg, enemyHp, killReward, miniOf } from '../../src/core/sim';
import { enemyLevel, gapMul, playerLevel } from '../../src/core/level';
import type { Enemy, Item, PlayerState, Profile, Run, Slot } from '../../src/core/types';
import { C, key } from '../../src/core/world';
import { B } from '../../src/data/balance';
import { BIOMES } from '../../src/data/biomes';
import { DIFFS, ECHOES, GENS, PACTS, PATH, UPGRADES, type Upgrade } from '../../src/data/economy';
import { ENEMY } from '../../src/data/enemies';
import { BASE } from '../../src/data/items';
import { PIECES } from '../../src/data/pieces';
import { RECIPE } from '../../src/data/recipes';

export type PathId = 'might' | 'legion' | 'craft';

export interface Strategy {
  id: string;
  lean: PathId;
  /** focus: the main Path first, the others later; spread: the three Paths in step from the start */
  order: 'focus' | 'spread';
  /** share of play time spent at the Soulstone (the rest is fighting, gathering, building) */
  stone: number;
  /** strikes a second while at the stone */
  cps: number;
  pacts: string[];
  /** Echo tree preference: weight per node (bought cheapest cost/weight first) */
  echo: Record<string, number>;
}

const ECHO_BASE: Record<string, number> = { memory: 4, legion: 2, knuckles: 1.5, strength: 1, chamber: 3, cheap: 1, paths: 1.5, quiet: 1.2, kin: 1, crew: 0.4, pockets: 0.6, second: 1, reaping: 0.6, fortune: 0.6, hands: 0.2, tools: 0.3, heir: 0.5, ascendant: 0.8, thrift: 0.4, hearth: 0.4, fleet: 0.1, clean: 1 };

export const STRATEGIES: Strategy[] = (['might', 'legion', 'craft'] as const).flatMap((lean) =>
  (['focus', 'spread'] as const).map((order): Strategy => ({
    id: `${lean}-${order}`,
    lean,
    order,
    stone: 0.4,
    cps: 4,
    pacts: ['best', 'best', 'best', 'best'],
    echo: {
      ...ECHO_BASE,
      ...(lean === 'might' ? { knuckles: 3.5, strength: 2, reaping: 1.5, second: 1.5, legion: 1 } : {}),
      ...(lean === 'legion' ? { legion: 4, crew: 1, second: 0.5 } : {}),
      ...(lean === 'craft' ? { memory: 5, fortune: 2, thrift: 1.5, ascendant: 3, heir: 1.5 } : {}),
    },
  })),
);

/** the same lean and Path order, with the Echo tree bought in a poor order (the Echo-gain node last, combat first) */
export const EXTRA: Strategy[] = STRATEGIES.filter((s) => s.order === 'spread').map((s) => ({
  ...s,
  id: `${s.id}-echoLate`,
  echo: { ...s.echo, chamber: 0.05, memory: 1, strength: 3, reaping: 2, hands: 1, tools: 1, fleet: 1 },
}));

export interface UniverseLog {
  u: number;
  hours: number;
  how: FleeHow | 'win' | 'cap';
  echoes: number;
  earned: number;
  stonePct: number;
  shatterH: number | null;
  bosses: number;
  ranks: Record<PathId, number>;
  pacts: string[];
  gearTier: number;
  gearQ: number;
  dps: number;
  maxHp: number;
  sps: number;
  achN: number;
  diag: string;
  /** hour of this universe when the stone had taken 10^x damage, x in quarter steps */
  cross: Record<string, number>;
  /** by land, when it first opened: a sword of that land, the next and two ahead, in minutes of income then */
  price: (number[] | null)[];
}

export interface CampaignResult {
  strategy: string;
  seed: number;
  universes: UniverseLog[];
  /** universe and total hours when the stone shattered (null: never) */
  shatterU: number | null;
  shatterTotalH: number | null;
  /** total hours until a way to beat Mister Hush was in hand (shatter + preparing a route) */
  winH: number | null;
  winRoute: string;
  /** seconds the bot's best slaying would take against Mister Hush once mortal, and the share of its health one hit takes */
  kingSlayS: number | null;
  kingHitPct: number | null;
  totalH: number;
  /** universe 1: would the bot's own damage kill Mister Hush in 10 minutes if he could be hurt? */
  u1SlayS: number;
  ms: number;
}

const DT = 5;
const DECIDE = 15;

interface Ctx {
  s: Strategy;
  profile: Profile;
  run: Run;
  p: PlayerState;
  /** life counters for the human-ish achievement model */
  played: number;
}

// ------------------------------------------------------------------ combat model

const landDefs = BIOMES.map((b) => {
  const list = b.spawns.filter((s) => !s[2]);
  let w = 0;
  let hp = 0;
  let dmg = 0;
  let souls = 0;
  for (const [id, wt] of list) {
    const d = ENEMY[id]!;
    w += wt;
    hp += d.hp * wt;
    dmg += d.dmg * wt;
    souls += d.souls * wt;
  }
  return { id: list[0]![0], hp: hp / w, dmg: dmg / w, souls: souls / w };
});

function fakeEnemy(k: string, lvl: number): Enemy {
  return { id: 0, k, x: 0, y: 0, hp: 1, mhp: 1, lvl, el: '', s: 0, t: 0, w: 0, a: 0, tx: 0, ty: 0, hx: 0, hy: 0, c: [], f: 1, hf: 0, stun: 0, slow: 0, boss: 0, raid: 0, stuck: 0, wa: 0, b0: 0 };
}

export function dpsOf(run: Run, p: PlayerState): number {
  const st = playerStats(run, p);
  return st.dmg * st.rate * (1 + (st.crit / 100) * (st.critd / 100));
}

/** damage one hit of `raw` does after armour */
function taken(run: Run, p: PlayerState, raw: number): number {
  const st = playerStats(run, p);
  return raw * (1 - st.armor / (st.armor + 6 * raw));
}

/** seconds of play a mini-boss kill takes (finding its den, the fight, the way back) */
const MINI_EVERY = 240;

const lvlOf = (run: Run, b: number): number => b + (run.universe - 1) * B.enemy.perUniverse;

/** how a land's ordinary creatures measure up: seconds to kill one, share of health one hit takes, souls each */
function landFight(run: Run, p: PlayerState, b: number): { ttk: number; hit: number; souls: number } {
  const L = landDefs[b]!;
  const def = ENEMY[L.id]!;
  const lvl = lvlOf(run, b);
  const hp = enemyHp(run, { ...def, hp: L.hp }, lvl, '', b);
  const e = fakeEnemy(L.id, lvl);
  const g = gap(run, p, e);
  const raw = enemyDmg(run, e, { k: 'melee', cd: 1, range: 1, wind: 0.5, rec: 0.3, r: 1, dm: 1 }) * (L.dmg / def.dmg) * g.take;
  // (an ordinary creature's kill is worth its listed souls: the land's average one instead of the one drawn)
  const souls = killReward(run, e, p) * (L.souls / def.souls);
  const st = playerStats(run, p);
  return { ttk: hp / (dpsOf(run, p) * g.deal), hit: taken(run, p, raw) / st.maxHp, souls };
}

/** levels: what the gap between the bot and an enemy does to both sides (B.level) */
const gap = (run: Run, p: PlayerState, e: Enemy): { deal: number; take: number } => gapMul(enemyLevel(run, e) - playerLevel(run, p));

/** a land's mini-boss in its den */
function miniFight(run: Run, p: PlayerState, b: number): { ttk: number; hit: number } {
  const id = miniOf(b)!;
  const def = ENEMY[id]!;
  const lvl = lvlOf(run, b);
  const e = fakeEnemy(id, lvl);
  const g = gap(run, p, e);
  const raw = enemyDmg(run, e, { k: 'slam', cd: 1, range: 1, wind: 1, rec: 0.6, r: 2, dm: 1.4 }) * g.take;
  return { ttk: enemyHp(run, def, lvl, '', b) / (dpsOf(run, p) * g.deal), hit: taken(run, p, raw) / playerStats(run, p).maxHp };
}

function bossFight(run: Run, p: PlayerState, b: number): { ttk: number; hit: number; souls: number } {
  const id = BIOMES[b]!.boss;
  const def = ENEMY[id]!;
  const lvl = lvlOf(run, b);
  const hp = enemyHp(run, def, lvl, '', b);
  const e = { ...fakeEnemy(id, lvl), boss: 1 as const };
  const g = gap(run, p, e);
  const raw = enemyDmg(run, e, { k: 'slam', cd: 1, range: 1, wind: 1, rec: 0.6, r: 2, dm: 1.4 }) * g.take;
  const st = playerStats(run, p);
  return { ttk: hp / (dpsOf(run, p) * g.deal), hit: taken(run, p, raw) / st.maxHp, souls: killReward(run, e, p) };
}

/** Mister Hush once he can be hurt: seconds to slay him and the share of health one of his slams takes */
export function kingFight(run: Run, p: PlayerState): { ttk: number; hit: number } {
  const d = DIFFS[run.diff] ?? DIFFS[4]!;
  const hp = B.king.hp * d.hp;
  const g = gap(run, p, fakeEnemy('king', 0));
  const raw = B.king.dmg * d.dmg * 1.2 * g.take;
  const st = playerStats(run, p);
  return { ttk: hp / (dpsOf(run, p) * g.deal), hit: taken(run, p, raw) / st.maxHp };
}

/** the land the bot farms (highest whose creatures die in 5 s and take under a third of its health a hit) */
function farmLand(run: Run, p: PlayerState): number {
  let best = 0;
  for (let b = 0; b < 6; b++) {
    if (b > 0 && !run.bosses[BIOMES[b - 1]!.boss]) break;
    const f = landFight(run, p, b);
    if (f.ttk <= 5 && f.hit <= 0.3) best = b;
  }
  return best;
}

// ------------------------------------------------------------------ income

interface Income {
  gen: number;
  strike: number;
  /** the part of strike income that does not come from the auto-breakers' second */
  strikeFlat: number;
  kill: number;
  total: number;
  land: number;
}

function income(c: Ctx): Income {
  const { run, p, s } = c;
  const m = modsOf(run);
  const gen = sps(run);
  const rate = (s.cps + m.autoStrike) * s.stone;
  const strike = rate * strikePower(run, p);
  const strikeFlat = Math.max(0, strike - rate * m.clickSps * gen * m.strikeAll);
  const land = farmLand(run, p);
  const f = landFight(run, p, land);
  const st = playerStats(run, p);
  const perKill = f.souls;
  // a kill every few seconds of fighting, plus walking to the next creature and rolling out of its attacks
  const kill = ((1 - s.stone) * perKill) / (f.ttk + 8);
  return { gen, strike, strikeFlat, kill, total: gen + strike + kill, land };
}

/** souls a second one more of each generator would add */
function genUnit(run: Run): Record<string, number> {
  const m = modsOf(run);
  const common = m.genAll * m.soulAll * (1 + teamGear(run).gen / 100);
  const out: Record<string, number> = {};
  for (const g of GENS) {
    let mul = m.genMul[g.id] ?? 1;
    for (const sy of m.syn) if (sy.a === g.id) mul *= 1 + sy.v * (run.gens[sy.b] ?? 0);
    out[g.id] = g.sps * mul * common;
  }
  return out;
}

function upgradeValue(c: Ctx, u: Upgrade, inc: Income, unit: Record<string, number>): number {
  const { run } = c;
  const m = modsOf(run);
  let v = 0;
  for (const e of u.eff) {
    if (e.k === 'genMul') v += unit[e.id!]! * (run.gens[e.id!] ?? 0) * (e.v - 1);
    else if (e.k === 'syn') v += unit[e.id!]! * (run.gens[e.id!] ?? 0) * e.v * (run.gens[e.id2!] ?? 0);
    else if (e.k === 'clickMul') v += inc.strikeFlat * (e.v - 1);
    else if (e.k === 'clickSps') v += e.v * inc.gen * m.strikeAll * (c.s.cps + m.autoStrike) * c.s.stone;
    else if (e.k === 'killSouls') v += inc.kill * (e.v - 1);
    else if (e.k === 'achMul') v += (inc.total * run.achN * B.ach.souls * e.v) / (1 + run.achN * B.ach.souls * m.achMul);
    else if (e.k === 'hunt') v += inc.total * 0.12;
    else v += inc.total * 0.015;
  }
  return v;
}

// ------------------------------------------------------------------ Paths

function nextPath(c: Ctx): PathId | null {
  const { run, s } = c;
  const r = { might: pathRank(run, 'might'), legion: pathRank(run, 'legion'), craft: pathRank(run, 'craft') };
  const max = (id: PathId): boolean => r[id] >= PATH[id]!.ranks.length;
  const others = (['might', 'legion', 'craft'] as PathId[]).filter((x) => x !== s.lean && !max(x));
  if (s.order === 'focus') {
    // the main Path first; one rank of another for every three of the main once it is well along
    const off = others.reduce((a, x) => a + r[x], 0);
    if (!max(s.lean) && (r[s.lean] < 6 || r[s.lean] < 3 * (off + 1))) return s.lean;
    if (!others.length) return max(s.lean) ? null : s.lean;
    return others.sort((a, b) => r[a] - r[b])[0]!;
  }
  // spread: keep all three in step, the main one a little ahead
  const w: Record<PathId, number> = { might: 1, legion: 1, craft: 1 };
  w[s.lean] = 1.5;
  const open = (['might', 'legion', 'craft'] as PathId[]).filter((x) => !max(x));
  if (!open.length) return null;
  return open.sort((a, b) => r[a] / w[a] - r[b] / w[b])[0]!;
}

// ------------------------------------------------------------------ gear

const GEAR_ORDER: [Slot, string][] = [['weapon', 'sword'], ['charm', 'charm'], ['chest', 'chest'], ['helm', 'helm'], ['legs', 'legs'], ['trinket', 'ring'], ['offhand', 'lantern']];

function gearTierCap(run: Run): number {
  let n = 0;
  for (const b of BIOMES) {
    if (!run.bosses[b.boss]) break;
    n++;
  }
  // a land's gear needs the core of the boss before it: tier n after n bosses, and Soulforged once all six are down
  return n >= 6 ? 7 : n;
}

/** what the bot wears in a slot (its weapon is the one in hand on the hand bar) */
const worn = (p: PlayerState, slot: Slot): Item | null => (slot === 'weapon' ? heldWeapon(p) : p.eq[slot]);
function wear(p: PlayerState, slot: Slot, it: Item): void {
  if (slot === 'weapon') {
    p.bar[0] = { k: 'item', it };
    p.hand = 0;
  } else p.eq[slot] = it;
}
/** the newest piece of gear (made after `uid0`), taken out of the backpack or off the hand bar */
function takeNew(p: PlayerState, uid0: number): Item | null {
  const b = p.bag.findIndex((it) => it.uid >= uid0);
  if (b >= 0) return p.bag.splice(b, 1)[0]!;
  const h = p.bar.findIndex((x) => x?.k === 'item' && x.it.uid >= uid0);
  if (h < 0) return null;
  const it = (p.bar[h] as { k: 'item'; it: Item }).it;
  p.bar[h] = null;
  return it;
}

/** a sword of the newest open land, the next and two ahead: their price in minutes of the income right now */
function priceNow(run: Run): number[] {
  const L = landsOpen(run) - 1;
  const inc = Math.max(1e-9, sps(run)) * 60;
  // minutes of income for that land's sword / the next / two ahead, then the income itself (souls a second)
  return [...[0, 1, 2].map((d) => recipeSouls(run, RECIPE[`sword${Math.min(7, L + d)}`]!) / inc), inc / 60];
}

/** materials for crafting are assumed gathered: they are put straight into the backpack */
function stock(run: Run, cost: Record<string, number>, n = 1): void {
  const p = run.players.me!;
  for (const m in cost) p.mats[m] = Math.max(p.mats[m] ?? 0, cost[m]! * n);
}

function placeHome(run: Run): void {
  const put = (id: string, dx: number, dy: number): void => {
    run.world.pieces[key(C + dx, C + dy)] = { id, hp: 100 };
  };
  put('bench', 2, 4);
  put('forge', 3, 3);
  put('anvil', -3, 3);
  put('pot', -2, 4);
  run.world.rev++;
}

const COSY = PIECES.filter((p) => p.comfort && p.layer === 'obj' && !['bench', 'forge', 'anvil', 'pot'].includes(p.id));
function addComfort(run: Run, n: number): void {
  const have = new Set(Object.values(run.world.pieces).map((p) => p.id));
  for (const p of COSY) {
    if (n <= 0) break;
    if (have.has(p.id)) continue;
    const i = Object.keys(run.world.pieces).length;
    run.world.pieces[key(C - 8 + (i % 8) * 2, C + 7 + Math.floor(i / 8) * 2)] = { id: p.id, hp: 50 };
    n--;
  }
  run.world.rev++;
}

const slotTier = (it: Item | null): number => (it ? BASE[it.b]!.tier : -1);

/** craft, re-roll and temper gear the bot can afford without starving its economy */
function tendGear(c: Ctx, inc: Income): void {
  const { run, p, s } = c;
  const fx: never[] = [];
  const cap = gearTierCap(run);
  const budget = (share: number): number => run.souls * share;
  for (const [slot, kind] of GEAR_ORDER) {
    const cur = worn(p, slot);
    if (slotTier(cur) >= cap) continue;
    const r = RECIPE[`${kind}${cap}`]!;
    if (recipeSouls(run, r) > budget(0.25)) continue;
    stock(run, recipeCost(run, r));
    const uid0 = run.nextId;
    if (!craft(run, p, r.id, 1, fx as never)) continue;
    const it = takeNew(p, uid0);
    if (it && (!cur || itemPower(it) >= itemPower(cur))) wear(p, slot, it);
    c.profile.life.crafts = (c.profile.life.crafts ?? 0) + 1;
  }
  // re-roll weapon and charm toward the finest quality (the craft lean leans on this)
  const rerollShare = s.lean === 'craft' ? 0.15 : 0.03;
  const qmax = qualityCap(run);
  for (const slot of ['weapon', 'charm', 'chest'] as Slot[]) {
    const it = worn(p, slot);
    if (!it || it.q >= qmax) continue;
    for (let i = 0; i < 6; i++) {
      const cost = rerollCost(run, it);
      if (cost.souls > budget(rerollShare)) break;
      p.mats.shard = Math.max(p.mats.shard ?? 0, cost.shards);
      const before = { q: it.q, r: [...it.r], a: it.a.map((a) => [...a] as [string, number]) };
      const pw = itemPower(it);
      if (!reroll(run, p, it.uid, fx as never)) break;
      if (itemPower(it) < pw) {
        // a person keeps the better one in mind and re-rolls again; the bot just keeps the better piece
        it.q = before.q;
        it.r = before.r;
        it.a = before.a;
      }
      if (it.q >= qmax) break;
    }
  }
  const temperShare = s.lean === 'craft' ? 0.12 : 0.04;
  for (const slot of ['weapon', 'charm', 'chest', 'helm', 'legs'] as Slot[]) {
    const it = worn(p, slot);
    if (!it) continue;
    for (let i = 0; i < 3 && it.l < B.gear.temperMax; i++) {
      const cost = temperCost(run, it);
      if (cost.souls > budget(temperShare)) break;
      p.mats.shard = Math.max(p.mats.shard ?? 0, cost.shards);
      if (!temper(run, p, it.uid, fx as never)) break;
    }
  }
  void inc;
}

// ------------------------------------------------------------------ one universe

function decide(c: Ctx): void {
  const { run, s } = c;
  // pacts the moment they open
  const pi = pactReady(run);
  if (pi >= 0) {
    const want = s.pacts[pi] ?? 'best';
    const opt = PACTS[pi]!.options.find((o) => o.id === want) ?? bestPact(c, pi);
    choosePact(run, opt.id);
  }
  for (let guard = 0; guard < 400; guard++) {
    const inc = income(c);
    const I = Math.max(inc.total, 1e-9);
    // a Path rank, when it is within reach, comes before anything else
    const path = nextPath(c);
    if (path) {
      const cost = pathCost(run, path);
      if (cost <= run.souls) {
        buyPath(run, path);
        continue;
      }
      const reach = path === s.lean || s.order === 'spread' ? 900 : 300;
      if (cost / I < reach && run.souls > 0) {
        // saving up for it: only tiny purchases meanwhile
        if (!buyBest(c, inc, run.souls - cost * 0.98 + run.souls * 0.02)) break;
        continue;
      }
    }
    if (!buyBest(c, inc, Infinity)) break;
  }
}

/** the Pact that adds most to this bot's income (gens, strikes and kills weighed by what they bring in now) */
function bestPact(c: Ctx, i: number): (typeof PACTS)[number]['options'][number] {
  const inc = income(c);
  let best = PACTS[i]!.options[0]!;
  let bv = -1;
  for (const o of PACTS[i]!.options) {
    let g = 1;
    let s = 1;
    let k = 1;
    for (const e of o.eff) {
      if (e.k === 'genAll') g *= e.v;
      else if (e.k === 'clickMul') s *= e.v;
      else if (e.k === 'killSouls') k *= e.v;
      else if (e.k === 'strikeAll') s *= e.v;
      else if (e.k === 'soulAll') (g *= e.v), (k *= e.v);
    }
    // a strike is mostly a share of the auto-breakers' second, so it moves with them
    const v = inc.gen * g + inc.strike * s * g + inc.kill * k;
    if (v > bv * 1.02) (bv = v), (best = o);
  }
  return best;
}

/** buy the gen or upgrade with the best payback, if it can be paid for within `limit` souls */
function buyBest(c: Ctx, inc: Income, limit: number): boolean {
  const { run } = c;
  const I = Math.max(inc.total, 1e-9);
  const unit = genUnit(run);
  let best: { score: number; cost: number; go: () => boolean } | null = null;
  const offer = (cost: number, gain: number, go: () => boolean): void => {
    if (!(gain > 0) || !(cost > 0)) return;
    const score = cost / I + cost / gain;
    if (!best || score < best.score) best = { score, cost, go };
  };
  for (const g of GENS) offer(genCost(run, g.id, 1), unit[g.id]!, () => buyGen(run, g.id, 1));
  for (const u of UPGRADES) {
    if (run.ups.includes(u.id) || !upgradeUnlocked(run, u)) continue;
    offer(upCost(run, u), upgradeValue(c, u, inc, unit), () => buyUpgrade(run, u.id));
  }
  const b = best as { score: number; cost: number; go: () => boolean } | null;
  if (!b || b.cost > run.souls || b.cost > Math.max(0, limit)) return false;
  return b.go();
}

function universe(c: Ctx, caps: { maxH: number }, res: CampaignResult, startH: number): UniverseLog {
  const { run, p, s, profile } = c;
  placeHome(run);
  p.x = C + 0.5;
  p.y = C + 2.2;
  let shatterH: number | null = null;
  let how: UniverseLog['how'] = 'cap';
  let bestRate = 0;
  let lastDecide = -DECIDE;
  let lastAch = 0;
  let lastCosy = 0;
  let lastGear = -60;
  let rift = false;
  let echoesAtFlee = 0;
  const fx: never[] = [];
  const cross: Record<string, number> = {};
  const price: (number[] | null)[] = [null, null, null, null, null, null];
  const sigils: number[] = [];
  let lastMini = -MINI_EVERY;
  let nextX = 10;
  while (true) {
    run.t += DT;
    const m = modsOf(run);
    if (run.king === 0 && !run.won) {
      const hrs = B.hunt.hours[Math.min(run.universe - 1, B.hunt.hours.length - 1)]!;
      run.hunt = Math.min(1, run.hunt + DT / (hrs * 3600 * m.hunt));
    }
    // a cycle of ten minutes: the first share at the stone, the rest out in the world
    const atStone = (run.t % 600) / 600 < s.stone;
    const inc = income(c);
    addSouls(run, inc.gen * DT, true, fx as never);
    if (atStone) addSouls(run, (s.cps + m.autoStrike) * strikePower(run, p) * DT, true, fx as never);
    else addSouls(run, (inc.kill / (1 - s.stone)) * DT, m.killStone > 0, fx as never);
    profile.life.strikes = (profile.life.strikes ?? 0) + (atStone ? s.cps * DT : 0);
    while (run.stone >= Math.pow(10, nextX)) {
      cross[nextX.toFixed(2)] = run.t / 3600;
      nextX += 0.25;
    }
    if (run.clean && shatterH === null) {
      shatterH = run.t / 3600;
      profile.shattered = 1;
    }
    // bosses and shrines, in land order
    for (let b = 0; b < 6; b++) {
      const id = BIOMES[b]!.boss;
      if (run.bosses[id]) continue;
      if (b > 0 && !run.bosses[BIOMES[b - 1]!.boss]) break;
      // three of the land's mini-bosses first (one every few minutes once the bot can beat one), for the sigils that
      // summon its boss
      if ((sigils[b] ?? 0) < B.mini.summon) {
        const mf = miniFight(run, p, b);
        if (mf.ttk <= 60 && mf.hit <= 0.35 && run.t - lastMini >= MINI_EVERY) {
          lastMini = run.t;
          sigils[b] = (sigils[b] ?? 0) + 1;
          addSouls(run, killReward(run, fakeEnemy(miniOf(b)!, lvlOf(run, b)), p), m.killStone > 0, fx as never);
          profile.life.miniKills = (profile.life.miniKills ?? 0) + 1;
        }
        break;
      }
      const f = bossFight(run, p, b);
      if (f.ttk <= 90 && f.hit <= 0.35 && run.t > 1800 * (b + 1)) {
        sigils[b] = 0;
        run.bosses[id] = 1;
        addSouls(run, f.souls, m.killStone > 0, fx as never);
        profile.life.bossKills = (profile.life.bossKills ?? 0) + 1;
        if (id === 'weaver') rift = true;
        if (b < 5) price[b + 1] = priceNow(run);
      }
      break;
    }
    if (!price[0] && run.t >= 120 && sps(run) > 0) price[0] = priceNow(run);
    for (let b = 0; b < 6; b++) {
      const bio = BIOMES[b]!;
      if (run.shrines[bio.id] || !run.bosses[bio.boss]) continue;
      const r = RECIPE[`relic${b}`]!;
      const cost = recipeSouls(run, r);
      if (run.souls > cost * 3) {
        run.souls -= cost;
        run.shrines[bio.id] = 1;
      }
    }
    if (run.t - lastCosy >= 900) {
      lastCosy = run.t;
      addComfort(run, 1);
    }
    if (run.t - lastDecide >= DECIDE) {
      lastDecide = run.t;
      decide(c);
    }
    if (run.t - lastGear >= 120) {
      lastGear = run.t;
      tendGear(c, inc);
    }
    if (run.t - lastAch >= 1800) {
      lastAch = run.t;
      humanLife(c, 1800);
      checkAchievements(profile, run, 0);
    }
    // Mister Hush arrives: flee through the Rift Gate (or tear a way out without one)
    const totalH = startH + run.t / 3600;
    if (run.clean) {
      const k = kingFight(run, p);
      const routes: [string, number][] = [];
      if (k.hit <= 0.4) routes.push(['slay', k.ttk * 2]);
      // the Soul Cannon has to be built first, then fed three shots
      if (run.bosses.cradle) routes.push(['unmake', (3 * cannonNeed(run) + Math.max(0, pieceCost(run, 'cannon').souls - run.souls)) / Math.max(1, inc.total) + 60]);
      if (Object.keys(run.shrines).length >= 6 && k.hit <= 0.6) routes.push(['banish', B.king.ritual * 1.5]);
      if (routes.length) {
        routes.sort((a, b) => a[1] - b[1]);
        const [route, secs] = routes[0]!;
        if (secs <= 900) {
          res.winH = totalH + secs / 3600;
          res.winRoute = route;
          res.kingSlayS = k.ttk;
          res.kingHitPct = k.hit * 100;
          run.won = route;
          run.king = 2;
          recordWin(profile, run);
          echoesAtFlee = echoGain(run, 'win');
          how = 'win';
          break;
        }
      }
      if (run.t > 3600 * 30) break;
      continue;
    }
    if (run.hunt >= 1) {
      how = rift ? 'rift' : 'tear';
      echoesAtFlee = echoGain(run, how);
      break;
    }
    // or earlier, once staying longer stops paying (Echoes per hour falling well below their best)
    if (run.t >= 3600 && run.t % 600 < DT) {
      const g = echoGain(run, 'rift');
      const rate = g / run.t;
      if (rate > bestRate) bestRate = rate;
      else if (rift && rate < bestRate * 0.6 && g > 2 * Math.max(10, profile.echoTotal)) {
        how = 'rift';
        echoesAtFlee = g;
        break;
      }
    }
    if (totalH > caps.maxH) break;
  }
  const st = playerStats(run, p);
  const worn = [...Object.values(p.eq), heldWeapon(p)].filter((x): x is Item => !!x);
  const log: UniverseLog = {
    u: run.universe,
    hours: run.t / 3600,
    how,
    echoes: echoesAtFlee,
    earned: run.earned,
    stonePct: Math.min(100, (100 * run.stone) / B.stone.hp),
    shatterH,
    bosses: Object.keys(run.bosses).length,
    ranks: { might: pathRank(run, 'might'), legion: pathRank(run, 'legion'), craft: pathRank(run, 'craft') },
    pacts: [...run.pacts],
    gearTier: heldWeapon(p) ? BASE[heldWeapon(p)!.b]!.tier : -1,
    gearQ: worn.length ? worn.reduce((a, b) => a + b.q, 0) / worn.length : 0,
    dps: dpsOf(run, p),
    maxHp: st.maxHp,
    sps: sps(run),
    achN: run.achN,
    diag: diag(c),
    cross,
    price,
  };
  return log;
}

function diag(c: Ctx): string {
  const { run } = c;
  const m = modsOf(run);
  const inc = income(c);
  const gens = GENS.map((g) => run.gens[g.id] ?? 0).join(',');
  const ups = run.ups.filter((u) => u[0] !== '@').length;
  const f = (n: number): string => n.toExponential(1);
  return `gens=[${gens}] ups=${ups} genAll=${f(m.genAll)} soulAll=${f(m.soulAll)} click=${f(m.clickMul)} kill=${f(m.killSouls)} hunt=${m.hunt.toFixed(2)} inc g/s/k=${f(inc.gen)}/${f(inc.strike)}/${f(inc.kill)} land=${inc.land} echo=${JSON.stringify(run.echo)}`;
}

/** the counters a person piles up while playing that the bot does not simulate one by one */
function humanLife(c: Ctx, secs: number): void {
  const L = c.profile.life;
  const h = secs / 3600;
  const add = (k: string, n: number): void => {
    L[k] = (L[k] ?? 0) + n * h;
  };
  add('kills', 140);
  add('trees', 60);
  add('rocks', 40);
  add('ores', 30);
  add('herbs', 30);
  add('steps', 9000);
  add('rolls', 90);
  add('skills', 60);
  add('potions', 5);
  add('meals', 2);
  add('notes', 2);
  add('chests', 2);
  add('built', 25);
  add('deaths', 0.4);
  add('playSec', secs);
  c.profile.totals.sec += secs;
}

function buyEchoes(c: { profile: Profile; s: Strategy }): void {
  const p = c.profile;
  for (let guard = 0; guard < 2000; guard++) {
    let best: { id: string; score: number } | null = null;
    for (const def of ECHOES) {
      const w = c.s.echo[def.id] ?? 0;
      if (w <= 0 || !echoOpen(p, def)) continue;
      const lvl = p.echo[def.id] ?? 0;
      if (lvl >= def.max) continue;
      const cost = echoCost(def, lvl);
      if (cost > p.echoes) continue;
      const score = cost / w;
      if (!best || score < best.score) best = { id: def.id, score };
    }
    if (!best || !buyEcho(p, best.id)) break;
  }
}

export function runCampaign(s: Strategy, seed: number, opts: { diff?: number; maxUniverses?: number; maxH?: number } = {}): CampaignResult {
  const t0 = Date.now();
  const profile = newProfile();
  profile.diff = opts.diff ?? 4;
  profile.updated = seed;
  const res: CampaignResult = { strategy: s.id, seed, universes: [], shatterU: null, shatterTotalH: null, winH: null, winRoute: '', kingSlayS: null, kingHitPct: null, totalH: 0, u1SlayS: 0, ms: 0 };
  let totalH = 0;
  const maxU = opts.maxUniverses ?? 12;
  for (let u = 1; u <= maxU; u++) {
    const run = startUniverse(profile, 'me', u, (seed * 7919 + u * 104729) >>> 0);
    const c: Ctx = { s, profile, run, p: run.players.me!, played: 0 };
    const log = universe(c, { maxH: opts.maxH ?? 200 }, res, totalH);
    if (u === 1) res.u1SlayS = kingFight(run, c.p).ttk;
    if (log.shatterH !== null && res.shatterU === null) {
      res.shatterU = u;
      res.shatterTotalH = totalH + log.shatterH;
    }
    totalH += log.hours;
    res.universes.push(log);
    if (log.how === 'win') {
      profile.run = null;
      break;
    }
    if (log.how === 'cap') break;
    flee(profile, 'me', log.how as FleeHow);
    buyEchoes(c);
  }
  res.totalH = totalH;
  res.ms = Date.now() - t0;
  return res;
}

