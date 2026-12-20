// The Soulstone: strikes, auto-breakers, upgrades, Paths and Pacts. Souls are plain numbers (they stay far below
// what a double can hold).
import { B } from '../data/balance';
import { GEN, GENS, PACTS, PATH, UPGRADE, type Upgrade } from '../data/economy';
import { modsOf, pathRank, playerStats, teamGear } from './mods';
import type { Fx, PlayerState, Run } from './types';
import { C } from './world';

/** souls a second from every auto-breaker */
export function sps(run: Run): number {
  const m = modsOf(run);
  let total = 0;
  for (const g of GENS) {
    const n = run.gens[g.id] ?? 0;
    if (!n) continue;
    let mul = m.genMul[g.id] ?? 1;
    for (const s of m.syn) if (s.a === g.id) mul *= 1 + s.v * (run.gens[s.b] ?? 0);
    total += n * g.sps * mul;
  }
  return total * m.genAll * m.soulAll * (1 + teamGear(run).gen / 100);
}

/** souls one strike frees for this player */
export function strikePower(run: Run, p: PlayerState): number {
  const m = modsOf(run);
  const s = playerStats(run, p);
  return ((1 + s.dmg * B.stone.weapon) * m.clickMul * (1 + s.click / 100) * m.soulAll + m.clickSps * sps(run)) * m.strikeAll;
}

/** add souls; `stone` souls also wear the Soulstone down */
export function addSouls(run: Run, n: number, stone: boolean, fx?: Fx[]): void {
  if (!(n > 0)) return;
  run.souls += n;
  run.earned += n;
  if (stone) {
    run.stone += n;
    if (!run.clean && run.stone >= B.stone.hp) {
      run.clean = 1;
      run.hunt = Math.max(run.hunt, 1);
      run.stats.shatterT = run.t;
      fx?.push({ t: 'cut', id: 'shatter' }, { t: 'boom', x: C, y: C, r: 9, c: '230,170,255' }, { t: 'sfx', n: 'shatter' });
    }
  }
}

/** how broken the Soulstone is, 0..1, on a scale where every crack is ten times harder than the last */
export function stonePct(run: Run): number {
  if (run.clean) return 1;
  return Math.min(1, Math.log10(1 + run.stone) / Math.log10(B.stone.hp));
}

export function strike(run: Run, p: PlayerState, fx: Fx[], auto = false): boolean {
  if (p.dead > 0) return false;
  if (Math.hypot(p.x - C, p.y - C) > B.stone.range) return false;
  if (!auto) {
    if (p.sb < 1) return false;
    p.sb -= 1;
  }
  const n = strikePower(run, p);
  addSouls(run, n, true, fx);
  p.stats.strikes = (p.stats.strikes ?? 0) + 1;
  p.stats.strikeSouls = (p.stats.strikeSouls ?? 0) + n;
  if (n > (p.stats.bestStrike ?? 0)) p.stats.bestStrike = n;
  if (!auto) fx.push({ t: 'hit', x: C + (p.x - C) * 0.25, y: C - 1.2 + (p.y - C) * 0.1, n, who: 's' });
  return true;
}

export function tickEconomy(run: Run, dt: number, fx: Fx[]): void {
  addSouls(run, sps(run) * dt, true, fx);
}

export function genCost(run: Run, id: string, n: number): number {
  const g = GEN[id];
  if (!g) return Infinity;
  const own = run.gens[id] ?? 0;
  const r = B.gen.grow;
  return g.cost * Math.pow(r, own) * ((Math.pow(r, n) - 1) / (r - 1)) * modsOf(run).shop;
}

/** how many of a generator the souls on hand can buy */
export function genMax(run: Run, id: string): number {
  const g = GEN[id];
  if (!g) return 0;
  const own = run.gens[id] ?? 0;
  const r = B.gen.grow;
  const unit = g.cost * Math.pow(r, own) * modsOf(run).shop;
  return Math.max(0, Math.floor(Math.log(1 + (run.souls * (r - 1)) / unit) / Math.log(r)));
}

export function buyGen(run: Run, id: string, n: number): boolean {
  if (n < 0) n = genMax(run, id);
  n = Math.floor(n);
  if (n < 1) return false;
  const cost = genCost(run, id, n);
  if (!(cost <= run.souls)) return false;
  run.souls -= cost;
  run.gens[id] = (run.gens[id] ?? 0) + n;
  run.stats.gensBought = (run.stats.gensBought ?? 0) + n;
  return true;
}

export const upCost = (run: Run, u: Upgrade): number => u.cost * modsOf(run).shop;

export function upgradeUnlocked(run: Run, u: Upgrade): boolean {
  const r = u.req;
  if (!r) return true;
  if (r.gen && (run.gens[r.gen[0]] ?? 0) < r.gen[1]) return false;
  if (r.ach && run.achN < r.ach) return false;
  if (r.earned && run.earned < r.earned) return false;
  if (r.boss && !run.bosses[r.boss]) return false;
  if (r.up && !run.ups.includes(r.up)) return false;
  return true;
}

export function buyUpgrade(run: Run, id: string): boolean {
  const u = UPGRADE[id];
  if (!u || run.ups.includes(id) || !upgradeUnlocked(run, u)) return false;
  const cost = upCost(run, u);
  if (!(cost <= run.souls)) return false;
  run.souls -= cost;
  run.ups.push(id);
  return true;
}

/** the next rank of a Path: dearer for every rank already taken in the other two */
export function pathCost(run: Run, id: string): number {
  const mine = pathRank(run, id);
  let other = 0;
  for (const p of ['might', 'legion', 'craft']) if (p !== id) other += pathRank(run, p);
  return B.path.cost0 * Math.pow(B.path.grow, mine) * Math.pow(B.path.cross, other) * modsOf(run).pathCost;
}

export function buyPath(run: Run, id: string): boolean {
  const def = PATH[id];
  if (!def || pathRank(run, id) >= def.ranks.length) return false;
  const cost = pathCost(run, id);
  if (!(cost <= run.souls)) return false;
  run.souls -= cost;
  run.ups.push('@' + id);
  return true;
}

/** the Pact waiting to be sworn, or -1 */
export function pactReady(run: Run): number {
  const i = run.pacts.length;
  const p = PACTS[i];
  return p && run.earned >= p.at ? i : -1;
}

export function choosePact(run: Run, id: string): boolean {
  const i = pactReady(run);
  if (i < 0 || !PACTS[i]!.options.some((o) => o.id === id)) return false;
  run.pacts.push(id);
  return true;
}
