// When does a first-time player build the Workbench, the Forge and the Alchemy Pot? A timeline of the opening, played
// with the game's own numbers: what each station, tool and piece of Flint gear costs (recipeCost / pieceCost), node
// health and tool power (as in hitNode), swing rate and damage (playerStats, the level gap), how thick trees, rocks,
// ore and bushes grow around the stone in this world, how far its dens and lair are, what creatures drop, and the
// mini-boss and boss health. Walking between nodes is the mean spacing of that node kind; a person is slower than this
// (they look around, fight what finds them, go home), which `B_SLACK` covers.
import { addPlayer, newRun } from '../../src/core/ascend';
import { pieceCost } from '../../src/core/build';
import { equip, recipeCost, rollItem } from '../../src/core/craft';
import { enemyLevel, gapMul, playerLevel } from '../../src/core/level';
import { playerStats } from '../../src/core/mods';
import { enemyHp, miniOf, spawnEnemy } from '../../src/core/sim';
import type { Run } from '../../src/core/types';
import { C, O, fixedPois, genAt, objAt } from '../../src/core/world';
import { B } from '../../src/data/balance';
import { BIOMES } from '../../src/data/biomes';
import { ENEMY } from '../../src/data/enemies';
import { RECIPE } from '../../src/data/recipes';

/** a person takes this much longer than the straight sum of the work */
const B_SLACK = 1.35;

export interface StationTimes {
  bench: number;
  forge: number;
  pot: number;
  /** minutes spent on each part of the opening */
  parts: Record<string, number>;
}

/** how thick a node kind grows within 60 tiles of the stone, and the mean walk between two of them */
function spacing(run: Run, o: number): number {
  let n = 0;
  let area = 0;
  for (let y = C - 60; y <= C + 60; y += 1)
    for (let x = C - 60; x <= C + 60; x += 1) {
      if (Math.hypot(x - C, y - C) > 60) continue;
      area++;
      if (objAt(run.world, x, y, 0) === o && genAt(run.world.seed, x, y).b === 0) n++;
    }
  return n ? 0.5 / Math.sqrt(n / area) : 60;
}

export function stationTimes(seed: number, universe = 1, echo: Record<string, number> = {}): StationTimes {
  const run = newRun({ seed, universe, diff: 4, echo, achN: 0, hostId: 'me', name: 'P', look: 0 });
  void addPlayer;
  const p = run.players.me!;
  const parts: Record<string, number> = {};
  let t = 0;
  const spend = (what: string, sec: number): void => {
    parts[what] = (parts[what] ?? 0) + (sec * B_SLACK) / 60;
    t += sec * B_SLACK;
  };
  const st = () => playerStats(run, p);
  const speed = st().speed;
  const startTool = Math.max(0, ...[run.axe, run.pick]);
  // gathering one material: nodes of a kind, hits each, what one gives
  const gather = (mat: string, n: number, o: number, hp: number, power: number, per: number): void => {
    if (n <= 0) return;
    const nodes = Math.ceil(n / (per * st().gather));
    const hits = Math.ceil(hp / power);
    spend(mat, nodes * (hits / st().rate + spacing(run, o) / speed));
  };
  const power = (tier: number): number => 1.2 * Math.pow(2.4, tier);
  const have: Record<string, number> = {};
  const need = (cost: Record<string, number>): void => {
    for (const m in cost) have[m] = (have[m] ?? 0) + cost[m]!;
  };
  const collect = (axe: number, pick: number): void => {
    // what is still owed, gathered the quickest way there is
    for (const m in have) {
      const n = have[m]!;
      if (n <= 0) continue;
      if (m === 'wood0') gather(m, n, O.tree, 5, power(axe), 4);
      else if (m === 'stone') gather(m, n, O.rock, 6, power(pick), 4);
      else if (m === 'ore0') gather(m, n, O.ore, 9, power(Math.max(1, pick)), 3);
      else if (m === 'herb0') gather(m, n, O.bush, 1, 1, 1.5);
      else if (m === 'dropA0' || m === 'dropB0') hunt(m, n);
      else continue;
      have[m] = 0;
    }
  };
  // creatures of the meadow: what one gives of a drop, and how long one takes to find and kill
  const hunt = (mat: string, n: number): void => {
    let per = 0;
    let w = 0;
    let ttk = 0;
    for (const [k, wt, night] of BIOMES[0]!.spawns) {
      if (night) continue;
      const def = ENEMY[k]!;
      w += wt;
      for (const [d, ch, most] of def.drops) if (d === mat) per += wt * ch * (1 + most) / 2;
      const e = spawnEnemy(run, k, C + 40, C, 0)!;
      ttk += wt * (e.mhp / (st().dmg * st().rate * gapMul(enemyLevel(run, e) - playerLevel(run, p)).deal));
      e.hp = 0;
    }
    run.enemies = [];
    per /= w;
    ttk /= w;
    spend(mat, Math.ceil(n / per) * (ttk + 8));
  };
  const walkTo = (what: string, x: number, y: number): void => spend(what, (2 * Math.hypot(x - C, y - C)) / speed);
  const fight = (what: string, k: string, land: number): void => {
    const def = ENEMY[k]!;
    const e = spawnEnemy(run, k, C + 40, C, land)!;
    const g = gapMul(enemyLevel(run, e) - playerLevel(run, p));
    run.enemies = [];
    spend(what, enemyHp(run, def, land, '', land) / (st().dmg * st().rate * g.deal) + 20);
  };
  const wear = (ids: string[]): void => {
    for (const id of ids) {
      const it = rollItem(run, id, 0, 1);
      p.bag.push(it);
      equip(p, it.uid);
    }
  };

  // 1) the Workbench, from wood chopped by hand
  need(pieceCost(run, 'bench').mats);
  collect(startTool, startTool);
  const bench = t / 60;
  // 2) a Flint axe and pickaxe by hand (unless the Echo tree already gave better), then Flint gear at the bench
  if (run.axe < 1) need(recipeCost(run, RECIPE.axe_1!));
  if (run.pick < 1) need(recipeCost(run, RECIPE.pick_1!));
  collect(startTool, startTool);
  const axe = Math.max(1, run.axe);
  const pick = Math.max(1, run.pick);
  const flint = ['sword0', 'helm0', 'chest0', 'legs0'];
  for (const id of flint) need(recipeCost(run, RECIPE[id]!));
  collect(axe, pick);
  wear(flint);
  // 3) the Forge: stone, wood, ore, and a Briar Heart from the nearest den
  need(pieceCost(run, 'forge').mats);
  delete have.sigil0;
  collect(axe, pick);
  const dens = fixedPois(seed).filter((d) => d.t === 'den' && d.b === 0).sort((a, b) => Math.hypot(a.x - C, a.y - C) - Math.hypot(b.x - C, b.y - C));
  walkTo('dens', dens[0]!.x, dens[0]!.y);
  fight('minis', miniOf(0)!, 0);
  const forge = t / 60;
  // 4) the Alchemy Pot: bars from the forge, herbs, and Bramble Heartwood: three more sigils, then the boss
  const pot = pieceCost(run, 'pot').mats;
  delete pot.core0;
  const bars = pot.bar0 ?? 0;
  delete pot.bar0;
  need(pot);
  const smelt = recipeCost(run, RECIPE.bar0!);
  for (const m in smelt) have[m] = (have[m] ?? 0) + smelt[m]! * bars;
  collect(axe, pick);
  for (let i = 0; i < B.mini.summon; i++) {
    const d = dens[(i + 1) % dens.length]!;
    walkTo('dens', d.x, d.y);
    fight('minis', miniOf(0)!, 0);
  }
  const lair = fixedPois(seed).find((d) => d.key === 'lair0')!;
  walkTo('boss', lair.x, lair.y);
  fight('boss', BIOMES[0]!.boss, 0);
  return { bench, forge, pot: t / 60, parts };
}
