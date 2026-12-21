// A fully enclosed room keeps the wild out: nothing grows in it, nothing is born in it, nothing gets pushed into it.
import { describe, expect, it } from 'vitest';
import { newRun } from '../../src/core/ascend';
import { SEALED, indoors, outsideSpot, rooms } from '../../src/core/build';
import { hitEnemy, spawnEnemy, step } from '../../src/core/sim';
import { playerStats } from '../../src/core/mods';
import type { Input, Run } from '../../src/core/types';
import { C, NODE, genAt, key, objAt } from '../../src/core/world';
import { B } from '../../src/data/balance';

const DT = 1 / 60;
const idle = (): Input => ({ mx: 0, my: 0, ax: 1, ay: 0, atk: false, sprint: false });

/** a 5×5 floor ringed by stone walls, its corner at (x0, y0) (walls at x0-1 … x0+5); returns the run */
function house(seed = 2024): { run: Run; x0: number; y0: number } {
  const run = newRun({ seed, universe: 1, diff: 4, echo: {}, achN: 0, hostId: 'me', name: 'Me', look: 0 });
  // somewhere with trees: the room is laid over generated nodes
  let x0 = C + 14;
  let y0 = C + 4;
  search: for (let r = 10; r < 50; r++)
    for (let a = 0; a < 24; a++) {
      const x = Math.floor(C + Math.cos(a * 0.2618) * r);
      const y = Math.floor(C + Math.sin(a * 0.2618) * r);
      let nodes = 0;
      for (let dy = 0; dy < 5; dy++) for (let dx = 0; dx < 5; dx++) if (NODE.has(genAt(run.world.seed, x + dx, y + dy).o)) nodes++;
      if (nodes >= 3) {
        x0 = x;
        y0 = y;
        break search;
      }
    }
  for (let y = y0 - 1; y <= y0 + 5; y++)
    for (let x = x0 - 1; x <= x0 + 5; x++) {
      const k = key(x, y);
      if (x === x0 - 1 || x === x0 + 5 || y === y0 - 1 || y === y0 + 5) run.world.pieces[k] = { id: 'wallStone', hp: 900 };
      else run.world.floors[k] = 'floorWood';
    }
  run.world.rev++;
  return { run, x0, y0 };
}

describe('a closed room', () => {
  it('is still a room when a bed or chest stands on bare ground inside it, and a second room through a door is one too', () => {
    const { run, x0, y0 } = house();
    // a chest put down before the floor: no floor under it
    delete run.world.floors[key(x0 + 1, y0 + 1)];
    run.world.pieces[key(x0 + 1, y0 + 1)] = { id: 'chest', hp: 200 };
    // a second room east of the first, through a door in the shared wall
    for (let y = y0 - 1; y <= y0 + 5; y++)
      for (let x = x0 + 5; x <= x0 + 9; x++) {
        const k = key(x, y);
        if (x === x0 + 5 || x === x0 + 9 || y === y0 - 1 || y === y0 + 5) run.world.pieces[k] = { id: 'wallStone', hp: 900 };
        else run.world.floors[k] = 'floorWood';
      }
    run.world.pieces[key(x0 + 5, y0 + 2)] = { id: 'doorWood', hp: 200 };
    run.world.rev++;
    const r = rooms(run.world);
    expect(r.count).toBe(2);
    expect(r.inside.has(key(x0 + 1, y0 + 1))).toBe(true);
    expect(r.roof.has(key(x0 + 5, y0 + 2))).toBe(true);
  });

  it('is found, and nothing grows inside it however long it waits', () => {
    const { run, x0, y0 } = house();
    expect(rooms(run.world).count).toBe(1);
    expect(indoors(run.world, x0 + 2.5, y0 + 2.5)).toBe(true);
    expect(indoors(run.world, x0 - 3, y0)).toBe(false);
    step(run, { me: idle() }, [], DT);
    let had = 0;
    for (let y = y0; y < y0 + 5; y++)
      for (let x = x0; x < x0 + 5; x++)
        if (NODE.has(genAt(run.world.seed, x, y).o)) {
          had++;
          expect(run.world.gone[key(x, y)]).toBe(SEALED);
        }
    expect(had).toBeGreaterThan(0);
    run.t += B.world.regrow * 50;
    step(run, { me: idle() }, [], DT);
    for (let y = y0; y < y0 + 5; y++) for (let x = x0; x < x0 + 5; x++) expect(objAt(run.world, x, y, run.t)).toBe(0);
  });

  it('nothing is born inside it, and a blink near it lands outside', () => {
    const { run, x0, y0 } = house();
    step(run, { me: idle() }, [], DT);
    for (let i = 0; i < 25; i++) {
      const e = spawnEnemy(run, i % 2 ? 'boar' : 'wolf', x0 + (i % 5) + 0.5, y0 + Math.floor(i / 5) + 0.5, 1, { raid: !!(i % 3) })!;
      expect(e).toBeTruthy();
      expect(indoors(run.world, e.x, e.y)).toBe(false);
    }
    // Mister Hush's blink lands 13 tiles from a player: put one inside so some blinks aim at the room
    const p = run.players.me!;
    p.x = x0 + 2.5;
    p.y = y0 + 2.5;
    run.king = 1;
    for (let i = 0; i < 40; i++) {
      run.flags.kingTp = -99;
      const king = run.enemies.find((e) => e.k === 'king');
      if (king) {
        king.x = p.x + 60;
        king.y = p.y;
      }
      step(run, { me: idle() }, [], DT);
      for (const e of run.enemies) expect(indoors(run.world, e.x, e.y), `${e.k} at ${e.x},${e.y}`).toBe(false);
    }
    expect(run.enemies.some((e) => e.k === 'king')).toBe(true);
    // any teleport aimed into the room is moved to the nearest spot outside its walls
    const [ox, oy] = outsideSpot(run.world, x0 + 2.5, y0 + 2.5, run.t);
    expect(indoors(run.world, ox, oy)).toBe(false);
    expect(Math.hypot(ox - (x0 + 2.5), oy - (y0 + 2.5))).toBeLessThan(6);
  });

  it('charges and knockback do not carry an enemy in, and one walled in is put outside', () => {
    const { run, x0, y0 } = house();
    const p = run.players.me!;
    p.x = x0 + 2.5;
    p.y = y0 + 2.5;
    p.inv = 1e9;
    // a boar charging the wall from outside, for a good while
    const boar = spawnEnemy(run, 'boar', x0 - 4.5, y0 + 2.5, 1)!;
    for (let i = 0; i < 600; i++) {
      boar.hp = boar.mhp;
      step(run, { me: idle() }, [], DT);
      expect(indoors(run.world, boar.x, boar.y)).toBe(false);
    }
    // knockback toward the wall, from a player standing outside
    const q = run.players.me!;
    q.x = x0 - 3.5;
    q.y = y0 + 2.5;
    const wolf = spawnEnemy(run, 'wolf', x0 - 1.6, y0 + 2.5, 1)!;
    const st = playerStats(run, q);
    for (let i = 0; i < 30; i++) {
      wolf.hp = wolf.mhp;
      hitEnemy(run, wolf, q, st, 1, [], { kb: 3 });
      expect(indoors(run.world, wolf.x, wolf.y)).toBe(false);
    }
    // walls built around an enemy: it is put outside on the next step
    const e = spawnEnemy(run, 'wolf', x0 + 20.5, y0 + 2.5, 1)!;
    e.x = x0 + 1.5;
    e.y = y0 + 1.5;
    step(run, { me: idle() }, [], DT);
    expect(indoors(run.world, e.x, e.y)).toBe(false);
    expect(Math.hypot(e.x - (x0 + 1.5), e.y - (y0 + 1.5))).toBeLessThan(8);
  });
});
