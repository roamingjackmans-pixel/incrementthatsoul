// What things cost in souls, measured against what you earn. Everything outside the Soulstone shop and the Echo tree
// (gear, tools, relics, draughts, building, the anvil) costs the larger of its listed price (times B.cost.souls) and
// some minutes of your auto-breakers' income: a few for your own land's gear, far more for the lands ahead
// (B.cost.min). The income used is smoothed (run.flags `inc_<owner>`, B.cost.smooth seconds) so prices drift instead
// of jumping each time you buy an auto-breaker.
import { B } from '../data/balance';
import { BIOMES } from '../data/biomes';
import { econOf, liveEcons, ownerOf } from './camp';
import { sps } from './economy';
import type { Econ, Run } from './types';

/** how many lands are open (the first, then one more for each boss beaten in order) */
export function landsOpen(run: Run): number {
  let n = 1;
  while (n < 6 && run.bosses[BIOMES[n - 1]!.boss]) n++;
  return n;
}

/** a camp's income for pricing: its smoothed souls a second (its live figure until the first step) */
export function incomeRef(run: Run, ec: Econ): number {
  const v = run.flags[`inc_${ownerOf(run, ec)}`];
  return v !== undefined && Number.isFinite(v) ? v : sps(run, ownerOf(run, ec));
}

/** move every live camp's priced income toward its souls a second (each step on the host) */
export function tickIncome(run: Run, dt: number): void {
  const a = Math.min(1, dt / B.cost.smooth);
  for (const ec of liveEcons(run)) {
    const k = `inc_${ownerOf(run, ec)}`;
    const now = sps(run, ownerOf(run, ec));
    const v = run.flags[k];
    run.flags[k] = v === undefined || !Number.isFinite(v) ? now : v + (now - v) * a;
  }
}

/** minutes of income a thing from land `land` is worth, for a camp that has `open` lands open */
export function minutesFor(land: number, open: number): number {
  const rel = land - (open - 1);
  const m = B.cost.min;
  if (rel + 1 < 0) return m[0]!;
  if (rel + 1 < m.length) return m[rel + 1]!;
  return m[m.length - 1]! * Math.pow(B.cost.beyond, rel + 2 - m.length);
}

/** the least a thing of land `land` costs, at `weight` times the gear price (B.cost.group / B.cost.piece). Things of
 *  lands ahead, and gear of your own land, cost their minutes of income. Things of older lands (and buildings of your
 *  own land, `easeOwn`) start at their minutes of income but level off toward a cap for their land
 *  (B.cost.cap0 × B.gear.soulsGrow^land × weight) and never pass it: early on a Workbench is a minute or two of souls,
 *  soon after it is a few hundred souls, next to nothing. */
export function priceFloor(run: Run, who: string | null | undefined, land: number, weight: number, easeOwn = false): number {
  if (!(weight > 0)) return 0;
  const ec = econOf(run, who);
  const open = landsOpen(run);
  const f = incomeRef(run, ec) * 60 * minutesFor(land, open) * weight;
  if (land > open - 1 || (land === open - 1 && !easeOwn)) return f;
  return ease(f, priceCap(land, weight));
}
/** the most a thing of an open land ever costs */
export const priceCap = (land: number, weight: number): number => B.cost.cap0 * Math.pow(B.gear.soulsGrow, Math.max(0, land)) * weight;
/** rises like `f` at first, then bends over toward `cap` without reaching it */
export const ease = (f: number, cap: number): number => (cap > 0 ? cap * (1 - Math.exp(-f / cap)) : f);
