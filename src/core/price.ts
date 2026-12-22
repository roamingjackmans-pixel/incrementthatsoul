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
    // the income each land opened at: its prices level off at minutes of that (priceCap)
    const open = landsOpen(run);
    for (let l = 0; l < open; l++) {
      const ok = `open_${ownerOf(run, ec)}_${l}`;
      if (run.flags[ok] === undefined) run.flags[ok] = run.flags[k]!;
    }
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
 *  lands ahead cost their minutes of income. Things of your own land and older ones start at their minutes of income
 *  but level off toward a cap for their land and never pass it: B.cost.capMin minutes of the income the land opened
 *  at (at least B.cost.cap0 × B.gear.soulsGrow^land), × weight. A Workbench settles just under 10,000 souls; a land
 *  reached at 60K souls a second prices its armour toward 10 minutes of that. */
export function priceFloor(run: Run, who: string | null | undefined, land: number, weight: number, capWeight = weight): number {
  if (!(weight > 0)) return 0;
  const ec = econOf(run, who);
  const open = landsOpen(run);
  const f = incomeRef(run, ec) * 60 * minutesFor(land, open) * weight;
  if (land > open - 1) return f;
  return ease(f, priceCap(run, who, land, capWeight));
}
/** the most a thing of an open land ever costs */
export function priceCap(run: Run, who: string | null | undefined, land: number, weight: number): number {
  const ec = econOf(run, who);
  // a land opening this very step (or in a save from before this was kept) opens at the income now
  const at = run.flags[`open_${ownerOf(run, ec)}_${Math.max(0, land)}`] ?? incomeRef(run, ec);
  return Math.max(B.cost.cap0 * Math.pow(B.gear.soulsGrow, Math.max(0, land)), B.cost.capMin * 60 * at) * weight;
}
/** rises like `f` at first, then bends over toward `cap` without reaching it */
export const ease = (f: number, cap: number): number => (cap > 0 ? cap * (1 - Math.exp(-f / cap)) : f);
