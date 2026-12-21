// Reaction time: on Normal every enemy attack must show where it will land for long enough that a person can see it
// and roll away. An aimed attack follows its target and only holds still for the last B.atk.lock seconds, so that is
// its warning; each go of a combo winds up again. Nothing in the rules shortens a wind-up (difficulty, elites and
// haste only touch damage, health, speed and cooldowns), so the data is the whole story. (tests/unit/dodge.test.ts
// checks the other half: that walking out of the warning is too slow.)
import { describe, expect, it } from 'vitest';
import { aims, lockOf } from '../../src/core/sim';
import { B } from '../../src/data/balance';
import { ELITES, ENEMIES, type Atk } from '../../src/data/enemies';

/** how long it shows where it will land: the wind-up, or for an aimed attack the part of it where the aim holds */
const warning = (a: Atk, wind: number): number => (aims(a) && a.k !== 'shot' ? Math.min(wind, lockOf(a)) : wind);

describe('enemy telegraphs', () => {
  it(`every attack warns for at least ${B.enemy.minWind} s, every go of a combo too`, () => {
    const short: string[] = [];
    for (const e of ENEMIES) {
      if (e.npc) continue;
      e.atks.forEach((a, i) => {
        if (a.dm <= 0) return;
        if (warning(a, a.wind) < B.enemy.minWind) short.push(`${e.id} attack ${i} (${a.k}): ${warning(a, a.wind)} s`);
        if (a.combo && warning(a, a.again ?? a.wind) < B.enemy.minWind) short.push(`${e.id} attack ${i} (${a.k}) again: ${a.again} s`);
      });
    }
    expect(short).toEqual([]);
  });

  it('the aim holds, and falling blasts burn, long enough to see', () => {
    expect(B.atk.lock).toBeGreaterThanOrEqual(B.enemy.minWind);
    expect(B.atk.fuse).toBeGreaterThanOrEqual(B.enemy.minWind);
  });

  it('elites change speed, not wind-ups', () => {
    for (const el of ELITES) expect(Object.keys(el)).not.toContain('wind');
  });
});
