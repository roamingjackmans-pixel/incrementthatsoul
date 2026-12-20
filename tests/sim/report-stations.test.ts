import { writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { stationTimes } from './stations';

// The opening is paced like V Rising: the Workbench within minutes, the Forge a good while later (it needs ore and a
// Briar Heart from a den's mini-boss), the Alchemy Pot later again (it needs Bramble Heartwood from the meadow's boss).
// A later universe may be quicker (the Echo tree), but must not collapse to nothing. Writes docs/balance/stations.md.
it('stations come at a V Rising pace', () => {
  const later = { hands: 2, tools: 1, strength: 3 };
  const rows: string[] = [];
  for (const seed of [1, 2, 3]) {
    const u1 = stationTimes(seed, 1);
    const u3 = stationTimes(seed, 3, later);
    rows.push(`| ${seed} | ${u1.bench.toFixed(1)} / ${u1.forge.toFixed(0)} / ${u1.pot.toFixed(0)} | ${u3.bench.toFixed(1)} / ${u3.forge.toFixed(0)} / ${u3.pot.toFixed(0)} |`);
    expect(u1.bench).toBeLessThanOrEqual(5);
    expect(u1.forge).toBeGreaterThanOrEqual(18);
    expect(u1.forge).toBeLessThanOrEqual(32);
    expect(u1.pot).toBeGreaterThanOrEqual(42);
    expect(u1.pot).toBeLessThanOrEqual(62);
    expect(u3.forge).toBeGreaterThanOrEqual(8);
    expect(u3.pot).toBeGreaterThanOrEqual(20);
  }
  const parts = stationTimes(1, 1).parts;
  writeFileSync('docs/balance/stations.md', [
    '# When the stations come (tests/sim/stations.ts)',
    '',
    'Minutes into a universe when a player first builds the Workbench / Forge / Alchemy Pot, from a timeline of the',
    'opening played with the game\'s own costs, node health, tool power, swing rate, level gap, node spacing around the',
    'stone, den and lair distances and creature drops (x1.35 for a person looking around and walking home). The later',
    'universe has Swift Hands 2, Tool Memory 1 and Old Strength 3 from the Echo tree.',
    '',
    '| seed | universe 1 | universe 3 |',
    '|---|---|---|',
    ...rows,
    '',
    `Where universe 1 (seed 1) spends its minutes: ${Object.entries(parts).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(', ')}.`,
    '',
  ].join('\n'));
});
