// What the Bestiary knows: what you have seen (remembered per save in profile.seen, `b_<creature>` and
// `i_<material or item base>`, across worlds and universes) and, in plain words, where each item comes from.
import type { App } from '../app';
import { BIOMES, matName, type MatDef } from '../data/biomes';
import { ENEMIES, ENEMY } from '../data/enemies';
import type { BaseDef } from '../data/items';
import { RECIPES, recipeMats, type Station } from '../data/recipes';

/** how near a creature must come to count as seen, tiles */
const SIGHT = 12;

/** mark what is on screen and in your hands as seen (called a few times a second while playing) */
export function noteSeen(app: App): void {
  const run = app.run;
  const p = app.me;
  if (!run || !p) return;
  const seen = app.profile.seen;
  for (const e of run.enemies) {
    if (e.hp <= 0 || seen[`b_${e.k}`] || Math.abs(e.x - p.x) > SIGHT || Math.abs(e.y - p.y) > SIGHT) continue;
    const d = ENEMY[e.k];
    if (d && !d.npc) seen[`b_${e.k}`] = 1;
  }
  for (const m in p.mats ?? {}) if ((p.mats[m] ?? 0) > 0 && !seen[`i_${m}`]) seen[`i_${m}`] = 1;
  const mark = (b: string | undefined): void => {
    if (b && !seen[`i_${b}`]) seen[`i_${b}`] = 1;
  };
  for (const it of p.bag) mark(it.b);
  for (const x of p.bar ?? []) mark(x?.it.b);
  for (const s in p.eq) mark(p.eq[s as keyof typeof p.eq]?.b);
}

const STATION: Record<Station, string> = { hand: 'by hand', bench: 'at a Workbench', forge: 'at a Forge', pot: 'at an Alchemy Pot', anvil: 'at a Soul Anvil' };
export const landName = (t: number): string => (t < 0 ? "Mister Hush's" : BIOMES[Math.min(5, t)]!.name);
const list = (xs: string[]): string => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

/** where a material comes from, in plain words */
export function matSources(m: MatDef): string[] {
  const out: string[] = [];
  const land = landName(m.tier);
  if (m.kind === 'wood') out.push(`Chopped from trees in ${land}${m.tier > 0 ? ` with an axe of tier ${m.tier} or better` : ' (bare hands will do, slowly)'}.`);
  else if (m.kind === 'stone') out.push('Broken from rocks anywhere, and now and then from ore.');
  else if (m.kind === 'ore') out.push(`Mined from ore in ${land} with a pickaxe of tier ${m.tier + 1} or better.`);
  else if (m.kind === 'herb') out.push(`Picked from bushes in ${land}, or grown in a Planter built there.`);
  else if (m.kind === 'key') out.push('Salvaging gear gives these, and ore sometimes holds one.');
  const by = ENEMIES.filter((e) => e.drops.some((d) => d[0] === m.id));
  if (by.length) out.push(`Dropped by ${list(by.map((e) => e.name))}.`);
  for (const r of RECIPES) {
    if (r.out.mat !== m.id) continue;
    out.push(`Made ${STATION[r.station]} from ${list(Object.entries(recipeMats(r)).map(([id, n]) => `${n} ${matName(id)}`))}.`);
  }
  if (m.desc) out.push(m.desc);
  return out;
}

/** where a piece of gear or a tool comes from */
export function gearSources(b: BaseDef): string[] {
  if (b.tool) return [b.tier === 1 ? 'Made by hand.' : `Made at a Workbench (needs what the master of ${landName(b.tier - 2)} leaves).`, 'Yours alone: everyone makes their own.'];
  const out = [`Made at a Workbench${b.tier > 0 ? ` (needs what the master of ${landName(b.tier - 1)} leaves)` : ''}, with a quality and stats of its own each time.`];
  if (b.tier > 0) out.push(`Found in treasure chests in ${landName(b.tier - 1)}, and left by its master.`);
  return out;
}

