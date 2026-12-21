// Dodging: every aimed enemy attack follows its target and only holds still for the last B.atk.lock seconds. A person
// who sees it hold and reacts (REACT) cannot walk or sprint out of it in any direction, but a roll then always gets
// them clear (src/core/sim.ts atkCovers, aimAt; src/data/enemies.ts).
import { describe, expect, it } from 'vitest';
import { newRun } from '../../src/core/ascend';
import { lockOf, spawnEnemy, step } from '../../src/core/sim';
import type { Input, Intent, Run } from '../../src/core/types';
import { C, NODE, blocked, key, objAt } from '../../src/core/world';
import { B } from '../../src/data/balance';
import { ENEMIES, type Atk, type EnemyDef } from '../../src/data/enemies';

const DT = 1 / 60;
/** how long a person takes to see the aim hold and act */
const REACT = 0.25;
const AIMED = new Set<Atk['k']>(['melee', 'slam', 'leap', 'sweep', 'line', 'charge']);
const DIRS = Array.from({ length: 8 }, (_, i) => [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)] as [number, number]);

/** an open patch inside the sanctuary (nothing spawns there to get in the way), trees and rocks cleared */
function openSpot(run: Run): [number, number] {
  for (let r = 6; r < 20; r++)
    for (let k = 0; k < 16; k++) {
      const x = Math.floor(C + Math.cos(k * 0.39) * r);
      const y = Math.floor(C + Math.sin(k * 0.39) * r);
      let ok = true;
      for (let dy = -9; dy <= 9 && ok; dy++)
        for (let dx = -9; dx <= 9 && ok; dx++) {
          if (NODE.has(objAt(run.world, x + dx, y + dy, run.t))) run.world.gone[key(x + dx, y + dy)] = run.t;
          if (blocked(run.world, x + dx, y + dy, run.t, true)) ok = false;
        }
      if (ok) return [x + 0.5, y + 0.5];
    }
  throw new Error('no open ground');
}

/** one go at dodging attack `ai` of `def`: walk aside from the start, then once the aim has held for REACT seconds
 *  either walk (sprinting) in direction `d` or roll that way. Hit? */
function trial(def: EnemyDef, ai: number, how: 'walk' | 'still' | 'roll' | 'stay', d: [number, number] | null): boolean {
  const run = newRun({ seed: 5, universe: 1, diff: 4, echo: {}, achN: 0, hostId: 'me', name: 'Me', look: 0 });
  step(run, {}, [], DT);
  run.enemies = [];
  const [px, py] = openSpot(run);
  const p = run.players.me!;
  p.x = px;
  p.y = py;
  p.hp = 1e15;
  p.inv = 0;
  const a = def.atks[ai]!;
  const gap = a.k === 'melee' ? 1.1 : Math.min(4, a.range * 0.6);
  const e = spawnEnemy(run, def.id, px + gap + (def.rad ?? 0), py, 0)!;
  e.c = e.c.map(() => 999);
  e.stun = 99;
  // on the move already: half a second of sprinting aside first (then back to the start, still moving)
  if (how === 'walk')
    for (let i = 0; i < 0.5 / DT; i++) {
      step(run, { me: { mx: 0, my: 1, ax: 1, ay: 0, atk: false, sprint: true } }, [], DT);
      p.y -= p.vy! * DT;
      p.ly = p.y;
    }
  e.stun = 0;
  e.s = 2;
  e.a = ai;
  e.t = e.w = a.wind;
  e.n = 0;
  // aimed as the rules aim it: where they are heading
  e.tx = p.x + (p.vx ?? 0) * B.atk.lead;
  e.ty = p.y + (p.vy ?? 0) * B.atk.lead;
  const decide = Math.max(0, a.wind - lockOf(a)) + REACT;
  let t = 0;
  let acted = false;
  let rolled = false;
  for (let i = 0; i < 4 / DT; i++) {
    const inp: Input = { mx: 0, my: how === 'walk' || how === 'roll' ? 1 : 0, ax: 1, ay: 0, atk: false, sprint: true };
    const intents: [string, Intent][] = [];
    if (t >= decide && d && (how === 'walk' || how === 'still')) {
      [inp.mx, inp.my] = d;
      acted = true;
    }
    // a roll: once the aim has held (a charge: just before it arrives, to go through it)
    const now = a.k === 'charge' ? e.s === 4 && Math.hypot(e.x - p.x, e.y - p.y) < 1.5 + (a.spd ?? 14) * 0.1 : t >= decide;
    if (how === 'roll' && d && now && !rolled) {
      intents.push(['me', { t: 'dodge', x: d[0], y: d[1] }]);
      rolled = true;
    }
    step(run, { me: inp }, intents, DT);
    t += DT;
    if ((p.stats.dmgTaken ?? 0) > 0) return true;
    if (e.s === 1 || e.hp <= 0) break;
  }
  return false;
}

const cases: { def: EnemyDef; ai: number; a: Atk }[] = [];
for (const def of ENEMIES) if (!def.npc) def.atks.forEach((a, ai) => AIMED.has(a.k) && cases.push({ def, ai, a }));

describe('dodging', () => {
  it('standing still, every aimed attack lands', () => {
    const missed = cases.filter((c) => !trial(c.def, c.ai, 'stay', null)).map((c) => `${c.def.id} ${c.a.k}`);
    expect(missed).toEqual([]);
  });

  it('no aimed attack can be walked out of once its aim holds', () => {
    const walked = cases.filter((c) => DIRS.some((d) => !trial(c.def, c.ai, 'walk', d) || !trial(c.def, c.ai, 'still', d))).map((c) => `${c.def.id} ${c.a.k}`);
    expect(walked).toEqual([]);
  });

  it('a roll once its aim holds always gets clear (in some direction)', () => {
    const stuck = cases.filter((c) => DIRS.every((d) => trial(c.def, c.ai, 'roll', d))).map((c) => `${c.def.id} ${c.a.k}`);
    expect(stuck).toEqual([]);
  });
});
