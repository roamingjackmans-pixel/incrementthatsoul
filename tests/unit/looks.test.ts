// The character maker's looks: they survive saves and the relay, older preset numbers still work, and only a
// newcomer or someone at a Mirror can change theirs.
import { describe, expect, it } from 'vitest';
import { addPlayer, newRun } from '../../src/core/ascend';
import { migrate } from '../../src/core/save';
import { step } from '../../src/core/sim';
import type { Intent, Look, Run } from '../../src/core/types';
import { key } from '../../src/core/world';
import { PARTS, PRESETS, asLook, fromCode, lookCode, randomLook } from '../../src/data/looks';

const DT = 1 / 60;
const world = (): Run => newRun({ seed: 31, universe: 1, diff: 4, echo: {}, achN: 0, hostId: 'me', name: 'Me', look: PRESETS[0]! });
const act = (run: Run, ...its: [string, Intent][]): void => void step(run, {}, its, DT);
const seq = (s: number) => (): number => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);

describe('looks', () => {
  it('every option list fits one code character, and every look survives its code', () => {
    for (const p of PARTS) expect(p.opts.length).toBeLessThanOrEqual(36);
    const r = seq(5);
    for (let i = 0; i < 200; i++) {
      const l = randomLook(r);
      expect(fromCode(lookCode(l))).toEqual(l);
    }
  });

  it('anything odd becomes a valid look: older preset numbers, junk, half a look', () => {
    expect(asLook(3)).toEqual(PRESETS[3]);
    expect(asLook(11)).toEqual(PRESETS[3]);
    const junk = asLook({ hair: 'nope', skin: 'moss', extra: 42 } as unknown as Look);
    expect(junk.hair).toBe(PARTS.find((p) => p.key === 'hair')!.opts[0]!.id);
    expect(junk.skin).toBe('moss');
    expect(asLook(null)).toEqual(PRESETS[0]);
    expect(asLook('zzzzzzzzzzzzzzzzzzzzzzzz')).toEqual(fromCode('0'));
  });

  it('a save from before the maker keeps a look close to its old one', () => {
    const p = migrate({ look: 4 as unknown as Look, run: null });
    expect(p.look).toEqual(PRESETS[4]);
  });

  it('someone coming back keeps the character they made in this world', () => {
    const run = world();
    addPlayer(run, 'g1', 'Ash', PRESETS[2]!);
    run.players.g1!.on = 0;
    addPlayer(run, 'g1', 'Ash', PRESETS[6]!);
    expect(run.players.g1!.look).toEqual(PRESETS[2]);
    expect(run.players.g1!.on).toBe(1);
  });

  it('a newcomer still making their character stays out of the world until they finish', () => {
    const run = world();
    const g = addPlayer(run, 'g1', 'Ash', PRESETS[2]!);
    g.wait = 1;
    g.on = 0;
    const x = g.x;
    // other intents wait; walking does nothing
    act(run, ['g1', { t: 'potion' }]);
    step(run, { g1: { mx: 1, my: 0, ax: 1, ay: 0, atk: false, sprint: true } }, [], DT);
    expect(g.x).toBe(x);
    // a returning connection does not let them in early
    addPlayer(run, 'g1', 'Ash', PRESETS[2]!);
    expect(g.on).toBe(0);
    const mine = randomLook(seq(9));
    act(run, ['g1', { t: 'look', code: lookCode(mine), name: 'Wren' }]);
    expect(g.wait).toBeUndefined();
    expect(g.on).toBe(1);
    expect(g.name).toBe('Wren');
    expect(g.look).toEqual(mine);
  });

  it('afterwards, a look only changes at a Mirror you may use', () => {
    const run = world();
    const me = run.players.me!;
    const before = { ...me.look };
    const other = randomLook(seq(3));
    act(run, ['me', { t: 'look', code: lookCode(other), name: '' }]);
    expect(me.look).toEqual(before);
    run.world.pieces[key(Math.floor(me.x) + 2, Math.floor(me.y))] = { id: 'mirror', hp: 60, o: 'me' };
    act(run, ['me', { t: 'look', code: lookCode(other), name: '' }]);
    expect(me.look).toEqual(other);
    expect(me.name).toBe('Me');
  });
});
