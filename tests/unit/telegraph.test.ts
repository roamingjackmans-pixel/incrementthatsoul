// Reaction time: on Normal every enemy attack must wind up (show its telegraph) for long enough that a person can see
// it and roll away. Nothing in the rules shortens a wind-up (difficulty, elites and haste only touch damage, health,
// speed and cooldowns), so the data is the whole story.
import { describe, expect, it } from 'vitest';
import { B } from '../../src/data/balance';
import { ELITES, ENEMIES } from '../../src/data/enemies';

describe('enemy telegraphs', () => {
  it(`every attack winds up for at least ${B.enemy.minWind} s`, () => {
    const short: string[] = [];
    for (const e of ENEMIES) {
      if (e.npc) continue;
      e.atks.forEach((a, i) => {
        if (a.dm > 0 && a.wind < B.enemy.minWind) short.push(`${e.id} attack ${i} (${a.k}): ${a.wind} s`);
      });
    }
    expect(short).toEqual([]);
  });

  it('elites change speed, not wind-ups', () => {
    for (const el of ELITES) expect(Object.keys(el)).not.toContain('wind');
  });
});
