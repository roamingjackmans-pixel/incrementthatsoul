// Achievements: each one is a condition on a counter. Counters live on the player in a universe (PlayerState.stats),
// are folded into the lifetime totals (Profile.life) as they grow, and a few come from the universe or the profile.
import { ACHIEVEMENTS, type AchDef, type Cond } from '../data/achievements';
import { GENS } from '../data/economy';
import { pieceIndex } from './build';
import { sps, stonePct } from './economy';
import { comfort, pathRank } from './mods';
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

export function runValue(run: Run, k: string): number {
  if (k.startsWith('gen:')) return run.gens[k.slice(4)] ?? 0;
  if (k.startsWith('mat:')) return run.mats[k.slice(4)] ?? 0;
  if (k.startsWith('path:')) return pathRank(run, k.slice(5));
  if (k.startsWith('piece:')) return pieceIndex(run.world).counts[k.slice(6)] ?? 0;
  switch (k) {
    case 'souls': return run.souls;
    case 'earned': return run.earned;
    case 'sps': return sps(run);
    case 't': return run.t;
    case 'hunt': return run.hunt * 100;
    case 'universe': return run.universe;
    case 'diff': return run.diff;
    case 'gens': return GENS.reduce((a, g) => a + (run.gens[g.id] ?? 0), 0);
    case 'genKinds': return GENS.reduce((a, g) => a + ((run.gens[g.id] ?? 0) > 0 ? 1 : 0), 0);
    case 'ups': return run.ups.filter((u) => u[0] !== '@').length;
    case 'paths': return pathRank(run, 'might') + pathRank(run, 'legion') + pathRank(run, 'craft');
    case 'pathMin': return Math.min(pathRank(run, 'might'), pathRank(run, 'legion'), pathRank(run, 'craft'));
    case 'pacts': return run.pacts.length;
    case 'comfort': return comfort(run);
    case 'pieces': return pieceIndex(run.world).total;
    case 'axe': return run.axe;
    case 'pick': return run.pick;
    case 'forge': return run.forge;
    case 'bosses': return Object.keys(run.bosses).length;
    case 'shrines': return Object.keys(run.shrines).length;
    case 'freed': return run.freed;
    case 'spirits': return run.spirits;
    case 'stone': return stonePct(run) * 100;
    case 'clean': return run.clean;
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

export function met(c: Cond, p: Profile, run: Run | null): boolean {
  if ('all' in c) return c.all.every((x) => met(x, p, run));
  if ('s' in c) return (p.life[c.s] ?? 0) >= c.n;
  if ('lo' in c) return p.life[c.lo] !== undefined && p.life[c.lo]! <= c.n;
  if ('r' in c) return !!run && runValue(run, c.r) >= c.n;
  if ('rlo' in c) return !!run && runValue(run, c.rlo) <= c.n;
  return profileValue(p, c.p) >= c.n;
}

/** how far along a condition is, 0..1 (for the progress bars) */
export function progress(c: Cond, p: Profile, run: Run | null): number {
  if ('all' in c) return c.all.reduce((a, x) => a + progress(x, p, run), 0) / c.all.length;
  if ('lo' in c || 'rlo' in c) return met(c, p, run) ? 1 : 0;
  const v = 's' in c ? (p.life[c.s] ?? 0) : 'r' in c ? (run ? runValue(run, c.r) : 0) : profileValue(p, c.p);
  if (c.n <= 0) return 1;
  // big targets fill on a log scale so the bar moves the whole way
  return Math.max(0, Math.min(1, c.n > 1e4 ? Math.log10(1 + v) / Math.log10(1 + c.n) : v / c.n));
}

/** award everything newly earned; returns the new ones */
export function checkAchievements(p: Profile, run: Run | null, now: number): AchDef[] {
  const out: AchDef[] = [];
  for (const a of ACHIEVEMENTS) {
    if (p.ach[a.id]) continue;
    if (met(a.c, p, run)) {
      p.ach[a.id] = now;
      out.push(a);
    }
  }
  return out;
}
