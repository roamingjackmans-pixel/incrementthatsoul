import { expect, it } from 'vitest';
import { runShard } from './jobs';

it('balance campaigns, shard 0', () => {
  for (const [job, r] of runShard(0)) {
    // the Cursed Soulstone never breaks in the first universe, and on Normal never before the fifth
    expect(r.universes[0]!.shatterH, job.key).toBeNull();
    if (job.diff === 4 && r.shatterU !== null) expect(r.shatterU, job.key).toBeGreaterThanOrEqual(5);
  }
});
