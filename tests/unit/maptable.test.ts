// The Map Table: everyone who may use it adds what they have uncovered to it; you, your guild, everyone in a shared camp.
import { describe, expect, it } from 'vitest';
import { addPlayer, newRun } from '../../src/core/ascend';
import { FOG_N, chartCells, decodeFog, encodeFog, mergeCharts } from '../../src/core/chart';
import { interactTarget, step } from '../../src/core/sim';
import type { Intent, Run } from '../../src/core/types';
import { key } from '../../src/core/world';
import { PIECE } from '../../src/data/pieces';

const DT = 1 / 60;
const world = (split: 0 | 1): Run => {
  const run = newRun({ seed: 4242, universe: 1, diff: 4, echo: {}, achN: 0, hostId: 'me', name: 'Me', look: 0 });
  run.split = split;
  step(run, {}, [], DT);
  return run;
};
const act = (run: Run, ...its: [string, Intent][]): void => void step(run, {}, its, DT);
/** a chart with cells [from, to) seen */
const chart = (from: number, to: number): string => {
  const s = new Uint8Array(FOG_N * FOG_N);
  s.fill(1, from, to);
  return encodeFog(s);
};
/** a Map Table built by `owner` next to them */
const table = (run: Run, owner: string): [number, number] => {
  const p = run.players[owner]!;
  const x = Math.floor(p.x) + 1;
  const y = Math.floor(p.y);
  run.world.pieces[key(x, y)] = { id: 'maptable', hp: PIECE.maptable!.hp, o: owner };
  return [x, y];
};
const near = (run: Run, id: string, x: number, y: number): void => {
  const p = run.players[id]!;
  p.x = x - 0.5;
  p.y = y + 0.5;
};

describe('the Map Table', () => {
  it('charts merge cell by cell', () => {
    const a = chart(10, 20);
    const b = chart(15, 40);
    const m = mergeCharts(a, b);
    expect(chartCells(m)).toBe(30);
    expect(decodeFog(m)[39]).toBe(1);
    expect(mergeCharts(undefined, a)).toBe(a);
  });

  it('keeps what everyone who used it had seen, and is offered as "Share maps"', () => {
    const run = world(0);
    addPlayer(run, 'g2', 'Two', 1);
    const [x, y] = table(run, 'me');
    near(run, 'me', x, y);
    const t = interactTarget(run, run.players.me!);
    expect(t?.key).toBe('chart');
    expect(t?.label).toBe('Share maps');
    const rev = run.world.rev;
    act(run, ['me', { t: 'chart', x, y, fog: chart(0, 100) }]);
    expect(chartCells(run.world.pieces[key(x, y)]!.m)).toBe(100);
    // guests are told: the world changed
    expect(run.world.rev).toBeGreaterThan(rev);
    near(run, 'g2', x, y);
    act(run, ['g2', { t: 'chart', x, y, fog: chart(5000, 5050) }]);
    expect(chartCells(run.world.pieces[key(x, y)]!.m)).toBe(150);
    // too far away: nothing
    run.players.g2!.x += 20;
    act(run, ['g2', { t: 'chart', x, y, fog: chart(9000, 9100) }]);
    expect(chartCells(run.world.pieces[key(x, y)]!.m)).toBe(150);
  });

  it('in an own-camps world only its builder and their guild may use it', () => {
    const run = world(1);
    addPlayer(run, 'g2', 'Two', 1);
    addPlayer(run, 'g3', 'Three', 2);
    const [x, y] = table(run, 'me');
    for (const id of ['me', 'g2', 'g3']) near(run, id, x, y);
    act(run, ['g3', { t: 'chart', x, y, fog: chart(0, 10) }]);
    expect(run.world.pieces[key(x, y)]!.m).toBeUndefined();
    expect(interactTarget(run, run.players.g3!)?.key).not.toBe('chart');
    act(run, ['me', { t: 'guild', op: 'invite', id: 'g2' }]);
    act(run, ['g2', { t: 'guild', op: 'accept', id: 'me' }]);
    act(run, ['g2', { t: 'chart', x, y, fog: chart(0, 10) }]);
    expect(chartCells(run.world.pieces[key(x, y)]!.m)).toBe(10);
  });
});
