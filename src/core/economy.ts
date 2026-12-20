// The Soulstone: strikes, auto-breakers, upgrades, Paths and Pacts. Souls are plain numbers (they stay far below
// what a double can hold).
//
// Every function here works on one camp's economy (see src/core/camp.ts). The optional last argument `who` is a
// player id: in an own-camps world it picks that player's camp; left out (or in a shared world) it is the Run itself,
// which is the host's camp and, in a shared world, everyone's.
import { B } from '../data/balance';
import { GEN, GENS, PACTS, PATH, PATHS, UPGRADE, type Upgrade } from '../data/economy';
import { econOf, liveEcons, ownerOf, pay, stoneAt, stoneOf } from './camp';
import { modsOf, pathRank, playerStats, teamGear } from './mods';
import type { Econ, Fx, PlayerState, Run } from './types';

export {
  HOST, campOf, econOf, ensureCamp, heldOf, isSplit, kingMortal, knowsPiece, knowsRecipe, lairKnown, mayUse, onMap, pay, sameGuild, stoneOf,
} from './camp';

/** souls a second from a camp's auto-breakers */
export function sps(run: Run, who?: string | null): number {
  return spsOf(run, econOf(run, who));
}

function spsOf(run: Run, ec: Econ): number {
  const m = modsOf(run, ec);
  let total = 0;
  for (const g of GENS) {
    const n = ec.gens[g.id] ?? 0;
    if (!n) continue;
    let mul = m.genMul[g.id] ?? 1;
    for (const s of m.syn) if (s.a === g.id) mul *= 1 + s.v * (ec.gens[s.b] ?? 0);
    total += n * g.sps * mul;
  }
  return total * m.genAll * m.soulAll * (1 + teamGear(run, ec).gen / 100);
}

/** souls one strike frees for this player (on their own Soulstone) */
export function strikePower(run: Run, p: PlayerState): number {
  const ec = econOf(run, p.id);
  const m = modsOf(run, ec);
  const s = playerStats(run, p);
  return ((1 + s.dmg * B.stone.weapon) * m.clickMul * (1 + s.click / 100) * m.soulAll + m.clickSps * spsOf(run, ec)) * m.strikeAll;
}

/** a camp's souls on hand */
export const soulsOf = (run: Run, who?: string | null): number => econOf(run, who).souls;

/** every soul held in the world (every camp's together) */
export function heldSouls(run: Run): number {
  let n = run.souls;
  for (const id in run.camps ?? {}) n += run.camps![id]!.souls;
  return n;
}

/** add earned souls to a camp; `stone` souls also wear that camp's Soulstone down. Souls from kills, chests and
 *  pickups go to whoever earned them (`who`). */
export function addSouls(run: Run, n: number, stone: boolean, fx?: Fx[], who?: string | null): void {
  addTo(run, econOf(run, who), n, stone, fx);
}

function addTo(run: Run, ec: Econ, n: number, stone: boolean, fx?: Fx[]): void {
  if (!(n > 0)) return;
  ec.souls += n;
  ec.earned += n;
  if (stone) {
    ec.stone += n;
    if (!ec.clean && ec.stone >= B.stone.hp) {
      ec.clean = 1;
      // the first Soulstone to shatter brings Mister Hush, and makes him mortal
      run.hunt = Math.max(run.hunt, 1);
      if (run.stats.shatterT === undefined) run.stats.shatterT = run.t;
      const at = stoneAt(run, ec);
      fx?.push({ t: 'cut', id: 'shatter' }, { t: 'boom', x: at.x, y: at.y, r: 9, c: '230,170,255' }, { t: 'sfx', n: 'shatter' });
    }
  }
}

/** how broken a camp's Soulstone is, 0..1, on a scale where every crack is ten times harder than the last */
export function stonePct(run: Run, who?: string | null): number {
  return stonePctOf(econOf(run, who));
}
export function stonePctOf(ec: Econ): number {
  if (ec.clean) return 1;
  return Math.min(1, Math.log10(1 + ec.stone) / Math.log10(B.stone.hp));
}

/** every Soulstone in the world, for drawing: where it stands, whose it is, how broken (0..1) and whether it is clean */
export function stones(run: Run): { id: string; x: number; y: number; pct: number; clean: 0 | 1 }[] {
  const out = [{ id: ownerOf(run, run), x: stoneAt(run, run).x, y: stoneAt(run, run).y, pct: stonePctOf(run), clean: run.clean }];
  if (run.split === 1) for (const id in run.camps ?? {}) {
    const c = run.camps![id]!;
    out.push({ id, x: c.x, y: c.y, pct: stonePctOf(c), clean: c.clean });
  }
  return out;
}

/** strike your own Soulstone (you must stand by it) */
export function strike(run: Run, p: PlayerState, fx: Fx[], auto = false): boolean {
  if (p.dead > 0) return false;
  const at = stoneOf(run, p.id);
  if (Math.hypot(p.x - at.x, p.y - at.y) > B.stone.range) return false;
  if (!auto) {
    if (p.sb < 1) return false;
    p.sb -= 1;
  }
  const n = strikePower(run, p);
  addSouls(run, n, true, fx, p.id);
  p.stats.strikes = (p.stats.strikes ?? 0) + 1;
  p.stats.strikeSouls = (p.stats.strikeSouls ?? 0) + n;
  if (n > (p.stats.bestStrike ?? 0)) p.stats.bestStrike = n;
  if (!auto) fx.push({ t: 'hit', x: at.x + (p.x - at.x) * 0.25, y: at.y - 1.2 + (p.y - at.y) * 0.1, n, who: 's' });
  return true;
}

/** every camp's auto-breakers (the host's, and those of guests who are here) feed their own camp */
export function tickEconomy(run: Run, dt: number, fx: Fx[]): void {
  for (const ec of liveEcons(run)) addTo(run, ec, spsOf(run, ec) * dt, true, fx);
}

export function genCost(run: Run, id: string, n: number, who?: string | null): number {
  const g = GEN[id];
  if (!g) return Infinity;
  const ec = econOf(run, who);
  const own = ec.gens[id] ?? 0;
  const r = B.gen.grow;
  return g.cost * Math.pow(r, own) * ((Math.pow(r, n) - 1) / (r - 1)) * modsOf(run, ec).shop;
}

/** how many of a generator the camp's souls on hand can buy */
export function genMax(run: Run, id: string, who?: string | null): number {
  const g = GEN[id];
  if (!g) return 0;
  const ec = econOf(run, who);
  const own = ec.gens[id] ?? 0;
  const r = B.gen.grow;
  const unit = g.cost * Math.pow(r, own) * modsOf(run, ec).shop;
  return Math.max(0, Math.floor(Math.log(1 + (ec.souls * (r - 1)) / unit) / Math.log(r)));
}

export function buyGen(run: Run, id: string, n: number, who?: string | null): boolean {
  if (n < 0) n = genMax(run, id, who);
  n = Math.floor(n);
  if (n < 1) return false;
  const ec = econOf(run, who);
  if (!pay(ec, genCost(run, id, n, who))) return false;
  ec.gens[id] = (ec.gens[id] ?? 0) + n;
  run.stats.gensBought = (run.stats.gensBought ?? 0) + n;
  return true;
}

export const upCost = (run: Run, u: Upgrade, who?: string | null): number => u.cost * modsOf(run, econOf(run, who)).shop;

export function upgradeUnlocked(run: Run, u: Upgrade, who?: string | null): boolean {
  const r = u.req;
  if (!r) return true;
  const ec = econOf(run, who);
  if (r.gen && (ec.gens[r.gen[0]] ?? 0) < r.gen[1]) return false;
  if (r.ach && run.achN < r.ach) return false;
  if (r.earned && ec.earned < r.earned) return false;
  if (r.boss && !run.bosses[r.boss]) return false;
  if (r.up && !ec.ups.includes(r.up)) return false;
  return true;
}

export function buyUpgrade(run: Run, id: string, who?: string | null): boolean {
  const u = UPGRADE[id];
  const ec = econOf(run, who);
  if (!u || ec.ups.includes(id) || !upgradeUnlocked(run, u, who)) return false;
  if (!pay(ec, upCost(run, u, who))) return false;
  ec.ups.push(id);
  return true;
}

/** the next rank of a Path: dearer for every rank already taken in the other two */
export function pathCost(run: Run, id: string, who?: string | null): number {
  // one ladder for all three Paths: the next rank costs the same whichever Path it is in, and only the ranks owned in
  // all of them together count (three ranks of the Legion make a first rank of Might cost a fourth rank's price)
  const ec = econOf(run, who);
  void id;
  let owned = 0;
  for (const p of PATHS) owned += pathRank(ec, p.id);
  return B.path.cost0 * Math.pow(B.path.grow, owned) * modsOf(run, ec).pathCost;
}

export function buyPath(run: Run, id: string, who?: string | null): boolean {
  const def = PATH[id];
  const ec = econOf(run, who);
  if (!def || pathRank(ec, id) >= def.ranks.length) return false;
  if (!pay(ec, pathCost(run, id, who))) return false;
  ec.ups.push('@' + id);
  return true;
}

/** the Pact waiting to be sworn, or -1 */
export function pactReady(run: Run, who?: string | null): number {
  const ec = econOf(run, who);
  const i = ec.pacts.length;
  const p = PACTS[i];
  return p && ec.earned >= p.at ? i : -1;
}

export function choosePact(run: Run, id: string, who?: string | null): boolean {
  const i = pactReady(run, who);
  if (i < 0 || !PACTS[i]!.options.some((o) => o.id === id)) return false;
  econOf(run, who).pacts.push(id);
  return true;
}
