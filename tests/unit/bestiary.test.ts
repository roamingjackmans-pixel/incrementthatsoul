// The Bestiary lists only what you have met, and says where every item comes from.
import { describe, expect, it } from 'vitest';
import { newRun } from '../../src/core/ascend';
import { rollItem } from '../../src/core/craft';
import { MAT, MATS } from '../../src/data/biomes';
import { ENEMIES } from '../../src/data/enemies';
import { BASES, TOOL_BASES } from '../../src/data/items';
import { gearSources, matSources, noteSeen } from '../../src/ui/lore';
import type { App } from '../../src/app';

describe('the Bestiary', () => {
  it('remembers creatures that came near and things you carried, and nothing else', () => {
    const run = newRun({ seed: 9, universe: 1, diff: 4, echo: {}, achN: 0, hostId: 'me', name: 'Me', look: 0 });
    const p = run.players.me!;
    const slime = ENEMIES.find((d) => d.tier === 0 && !d.boss && !d.mini && !d.npc)!;
    const far = ENEMIES.find((d) => d.tier === 1 && !d.boss && !d.mini)!;
    run.enemies = [
      { k: slime.id, x: p.x + 3, y: p.y, hp: 5 } as never,
      { k: far.id, x: p.x + 60, y: p.y, hp: 5 } as never,
      { k: 'villager', x: p.x + 1, y: p.y, hp: 5 } as never,
    ];
    p.mats = { wood0: 3 };
    p.bag = [rollItem(run, 'helm1', 0)];
    const app = { run, me: p, profile: { seen: {} as Record<string, 1> } } as unknown as App;
    noteSeen(app);
    const seen = app.profile.seen;
    expect(seen[`b_${slime.id}`]).toBe(1);
    expect(seen[`b_${far.id}`]).toBeUndefined();
    expect(seen.b_villager).toBeUndefined();
    expect(seen.i_wood0).toBe(1);
    expect(seen.i_helm1).toBe(1);
    expect(seen.i_stone).toBeUndefined();
  });

  it('says where every item comes from', () => {
    for (const m of MATS) expect(matSources(m).length, m.id).toBeGreaterThan(0);
    for (const b of [...BASES, ...TOOL_BASES]) expect(gearSources(b).length, b.id).toBeGreaterThan(0);
    expect(matSources(MAT.bar0!).join(' ')).toMatch(/Forge/);
    expect(matSources(MAT.dropA0!).join(' ')).toMatch(/Dropped by/);
  });
});
