// The campaigns `npm run balance` plays, split across shard files so Vitest runs them on several cores at once.
// Each shard writes its results to a scratch folder; tests/sim/setup.ts turns them into docs/balance/report.md.
import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { EXTRA, STRATEGIES, runCampaign, type CampaignResult, type Strategy } from './bot';

export const SHARDS = 6;
export const RUNS_DIR = join(tmpdir(), 'its-balance-runs');

export interface Job {
  key: string;
  group: 'main' | 'echoOrder' | 'player' | 'diff';
  label: string;
  strategy: Strategy;
  seed: number;
  diff: number;
}

const byId = (id: string): Strategy => [...STRATEGIES, ...EXTRA].find((s) => s.id === id)!;

export const JOBS: Job[] = [
  ...STRATEGIES.flatMap((s) => [1, 2].map((seed): Job => ({ key: `${s.id}#${seed}`, group: 'main', label: s.id, strategy: s, seed, diff: 4 }))),
  ...EXTRA.map((s): Job => ({ key: `${s.id}#1`, group: 'echoOrder', label: s.id, strategy: s, seed: 1, diff: 4 })),
  // other kinds of player: less time at the stone and slower clicking, or more of both
  ...['legion-spread', 'might-focus'].flatMap((id) => [
    { key: `${id}-casual#1`, group: 'player' as const, label: `${id}, casual (25% at the stone, 2 strikes/s)`, strategy: { ...byId(id), id: `${id}-casual`, stone: 0.25, cps: 2 }, seed: 1, diff: 4 },
    { key: `${id}-keen#1`, group: 'player' as const, label: `${id}, keen (60% at the stone, 6 strikes/s)`, strategy: { ...byId(id), id: `${id}-keen`, stone: 0.6, cps: 6 }, seed: 1, diff: 4 },
  ]),
  ...[1, 7].map((diff): Job => ({ key: `legion-spread-d${diff}#1`, group: 'diff', label: `legion-spread on difficulty ${diff}`, strategy: byId('legion-spread'), seed: 1, diff })),
];

export function runShard(i: number): [Job, CampaignResult][] {
  mkdirSync(RUNS_DIR, { recursive: true });
  const out: [Job, CampaignResult][] = [];
  JOBS.forEach((job, j) => {
    if (j % SHARDS !== i) return;
    const r = runCampaign(job.strategy, job.seed, { diff: job.diff, maxUniverses: 9 });
    writeFileSync(join(RUNS_DIR, `${job.key.replace(/[^\w-]/g, '_')}.json`), JSON.stringify({ job: { ...job, strategy: job.strategy.id }, result: r }));
    out.push([job, r]);
  });
  return out;
}
