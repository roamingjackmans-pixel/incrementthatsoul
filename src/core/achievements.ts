// Achievements: each one is a condition on a counter. Counters live on the player in a universe (PlayerState.stats),
// are folded into the lifetime totals (Profile.life) as they grow, and a few come from the universe or the profile.
import { ACHIEVEMENTS, type AchDef, type Cond } from '../data/achievements';
import { GENS } from '../data/economy';
import { pieceIndex } from './build';
import { econOf, sps, stonePct } from './economy';
import { comfort, pathRank } from './mods';
import { matTotal } from './pack';
import type { Profile, Run } from './types';

/** counters where the best (highest) value is kept, rather than a running total */
const MAXK = new Set(['bestStrike', 'cps', 'strikes10', 'strikes60', 'kills60', 'kills10', 'maxHit', 'dodges10', 'bestQ', 'bestTier', 'bestTemper', 'bestEcho', 'bestSps', 'bestSouls', 'bestComfort', 'earned10', 'earned60']);
/** counters where the lowest value is kept (best times) */
const isMin = (k: string): boolean => k.startsWith('bt_') || k.startsWith('ba_') || k === 'kingTime' || k === 'winSec' || k === 'fleeSec' || k === 'winU' || k === 'winT';
export const statKind = (k: string): 'max' | 'min' | 'sum' => (MAXK.has(k) ? 'max' : isMin(k) ? 'min' : 'sum');

/** fold what changed in a player's universe counters since last time into the lifetime totals */
export function absorb(life: Record<string, number>, prev: Record<string, number>, cur: Record<string, number>): void {
  for (const k in cur) {
    const v = cur[k]!;
    const kind = statKind(k);
    if (kind === 'max') {
      if (v > (life[k] ?? 0)) life[k] = v;
    } else if (kind === 'min') {
      if (life[k] === undefined || v < life[k]!) life[k] = v;
    } else {
      const d = v - (prev[k] ?? 0);
      if (d > 0) life[k] = (life[k] ?? 0) + d;
    }
  }
}

/** a number about the universe. Camp numbers (souls, auto-breakers, materials...) are the camp of player `who` (the
 *  host's when left out, and everyone's in a shared world). */
export function runValue(run: Run, k: string, who?: string | null): number {
  const ec = econOf(run, who);
  if (k.startsWith('gen:')) return ec.gens[k.slice(4)] ?? 0;
  if (k.startsWith('mat:')) return matTotal(run, who, k.slice(4));
  if (k.startsWith('path:')) return pathRank(ec, k.slice(5));
  if (k.startsWith('piece:')) return pieceIndex(run.world).counts[k.slice(6)] ?? 0;
  switch (k) {
    case 'souls': return ec.souls;
    case 'earned': return ec.earned;
    case 'sps': return sps(run, who);
    case 't': return run.t;
    case 'hunt': return run.hunt * 100;
    case 'universe': return run.universe;
    case 'diff': return run.diff;
    case 'gens': return GENS.reduce((a, g) => a + (ec.gens[g.id] ?? 0), 0);
    case 'genKinds': return GENS.reduce((a, g) => a + ((ec.gens[g.id] ?? 0) > 0 ? 1 : 0), 0);
    case 'ups': return ec.ups.filter((u) => u[0] !== '@').length;
    case 'paths': return pathRank(ec, 'might') + pathRank(ec, 'legion') + pathRank(ec, 'craft');
    case 'pathMin': return Math.min(pathRank(ec, 'might'), pathRank(ec, 'legion'), pathRank(ec, 'craft'));
    case 'pacts': return ec.pacts.length;
    case 'comfort': return comfort(run, ec);
    case 'pieces': return pieceIndex(run.world).total;
    case 'axe': return ec.axe;
    case 'pick': return ec.pick;
    case 'forge': return ec.forge;
    case 'bosses': return Object.keys(run.bosses).length;
    case 'shrines': return Object.keys(run.shrines).length;
    case 'freed': return run.freed;
    case 'spirits': return run.spirits;
    case 'stone': return stonePct(run, who) * 100;
    case 'clean': return ec.clean;
    case 'king': return run.king;
    case 'won': return run.won ? 1 : 0;
    case 'players': return Object.values(run.players).filter((p) => p.on).length;
    default: return run.stats[k] ?? 0;
  }
}

export function profileValue(p: Profile, k: string): number {
  if (k.startsWith('win:')) return p.wins[k.slice(4)] ?? 0;
  if (k.startsWith('echo:')) return p.echo[k.slice(5)] ?? 0;
  switch (k) {
    case 'universes': return p.universes;
    case 'echoTotal': return p.echoTotal;
    case 'echoes': return p.echoes;
    case 'ach': return Object.keys(p.ach).length;
    case 'winAny': return Math.max(0, ...Object.values(p.wins));
    case 'winKinds': return Object.values(p.wins).filter((v) => v > 0).length;
    case 'winAll': return Math.min(p.wins.slay ?? 0, p.wins.banish ?? 0, p.wins.unmake ?? 0);
    case 'hours': return p.totals.sec / 3600;
    case 'echoLevels': return Object.values(p.echo).reduce((a, b) => a + b, 0);
    case 'shattered': return p.shattered;
    default: return 0;
  }
}

export function met(c: Cond, p: Profile, run: Run | null, who?: string | null): boolean {
  if ('all' in c) return c.all.every((x) => met(x, p, run, who));
  if ('s' in c) return (p.life[c.s] ?? 0) >= c.n;
  if ('lo' in c) return p.life[c.lo] !== undefined && p.life[c.lo]! <= c.n;
  if ('r' in c) return !!run && runValue(run, c.r, who) >= c.n;
  if ('rlo' in c) return !!run && runValue(run, c.rlo, who) <= c.n;
  return profileValue(p, c.p) >= c.n;
}

/** how far along a condition is, 0..1 (for the progress bars) */
export function progress(c: Cond, p: Profile, run: Run | null, who?: string | null): number {
  if ('all' in c) return c.all.reduce((a, x) => a + progress(x, p, run, who), 0) / c.all.length;
  if ('lo' in c || 'rlo' in c) return met(c, p, run, who) ? 1 : 0;
  const v = 's' in c ? (p.life[c.s] ?? 0) : 'r' in c ? (run ? runValue(run, c.r, who) : 0) : profileValue(p, c.p);
  if (c.n <= 0) return 1;
  // big targets fill on a log scale so the bar moves the whole way
  return Math.max(0, Math.min(1, c.n > 1e4 ? Math.log10(1 + v) / Math.log10(1 + c.n) : v / c.n));
}

/** award everything newly earned (camp numbers from player `who`'s camp: pass your own id); returns the new ones */
export function checkAchievements(p: Profile, run: Run | null, now: number, who?: string | null): AchDef[] {
  const out: AchDef[] = [];
  for (const a of ACHIEVEMENTS) {
    if (p.ach[a.id]) continue;
    if (met(a.c, p, run, who)) {
      p.ach[a.id] = now;
      out.push(a);
    }
  }
  return out;
}
