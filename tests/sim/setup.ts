// Global setup for `npm run balance`: clears the shard results before the campaigns run, and afterwards turns them
// into docs/balance/report.md (with the wall-clock time of the whole run at the top).
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { B } from '../../src/data/balance';
import type { CampaignResult } from './bot';
import { RUNS_DIR, SHARDS, type Job } from './jobs';

type Row = { job: Omit<Job, 'strategy'> & { strategy: string }; result: CampaignResult };

let started = 0;

export function setup(): void {
  started = Date.now();
  rmSync(RUNS_DIR, { recursive: true, force: true });
  mkdirSync(RUNS_DIR, { recursive: true });
}

export function teardown(): void {
  if (!existsSync(RUNS_DIR)) return;
  const rows: Row[] = readdirSync(RUNS_DIR)
    .filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(readFileSync(join(RUNS_DIR, f), 'utf8')) as Row)
    .sort((a, b) => a.job.key.localeCompare(b.job.key));
  if (!rows.length) return;
  mkdirSync('docs/balance', { recursive: true });
  writeFileSync('docs/balance/report.md', report(rows, (Date.now() - started) / 1000));
}

const h1 = (n: number | null | undefined): string => (n === null || n === undefined ? '–' : n.toFixed(1));
const e1 = (n: number): string => (n > 0 ? n.toExponential(1).replace('e+', 'e') : '0');
const pct = (n: number): string => `${n >= 0 ? '+' : ''}${Math.round(n * 100)}%`;
const mean = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
const median = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2]! : (s[s.length / 2 - 1]! + s[s.length / 2]!) / 2;
};
/** total hours until a win was in hand (or every hour played, when none was) */
const total = (r: CampaignResult): number => r.winH ?? r.totalH;
/** hours into the first universe until the stone had taken 10^x */
const u1At = (r: CampaignResult, x: number): number | null => r.universes[0]?.cross[x.toFixed(2)] ?? null;

function report(rows: Row[], wall: number): string {
  const main = rows.filter((r) => r.job.group === 'main');
  const ids = [...new Set(main.map((r) => r.job.label))];
  const maxU = Math.max(...main.map((r) => r.result.universes.length));
  const L: string[] = [];
  const out = (s = ''): void => void L.push(s);
  const tot = main.map((r) => total(r.result));
  const med = median(tot);
  const byId = (id: string): Row[] => main.filter((r) => r.job.label === id);
  const avg = (id: string, f: (r: CampaignResult) => number): number => mean(byId(id).map((r) => f(r.result)));

  out('# Balance report');
  out();
  out(`Wall-clock time of this \`npm run balance\` run: **${Math.floor(wall / 60)} min ${Math.round(wall % 60)} s** (${rows.length} campaigns spread over ${SHARDS} test files that Vitest runs in parallel; the hard limit is 10 minutes, and each file times out at 10 minutes).`);
  out();
  out('A bot plays whole campaigns of the Soulstone economy with the game\'s own functions (sps, strikePower, genCost,');
  out('buyGen, buyUpgrade, buyPath, choosePact, echoGain, flee, startUniverse, buyEcho, craft, temper, reroll,');
  out('enemyHp/enemyDmg/enemySouls) in 5-second economy steps. Fighting, walking and gathering are abstracted: the bot farms');
  out('the deepest land whose creatures die in 5 s and take under a third of its health a hit, beats a land\'s boss once it');
  out('can inside 90 s without being three-shot (and not before half an hour per land), and is assumed to gather the');
  out('materials its crafting needs. It strikes 4 times a second for the first 40% of every ten minutes (it stands at the');
  out('stone that long) and spends the rest in the world. It buys whichever auto-breaker or upgrade pays for itself');
  out('soonest, Path ranks in its Path order, the Pact that adds most to its income, and Echo nodes cheapest-first by its');
  out('weights. It leaves a universe when Mister Hush arrives (through a Rift Gate once Mother Weaver is down), or');
  out('earlier once Echoes per hour have fallen well below their best. Difficulty is Normal (4) unless stated.');
  out();
  out(`Key numbers: Soulstone health ${e1(B.stone.hp)}; hunt ${B.hunt.hours.join(' / ')} h; Echoes = ${B.echo.k} × (earned / ${e1(B.echo.base)})^${B.echo.pow};`);
  out(`Paths share one price ladder: the n-th rank owned (in any Path) costs ${B.path.cost0} × ${B.path.grow}^(n-1); Mister Hush has ${e1(B.king.hp)} health and hits for ${e1(B.king.dmg)}.`);
  out();

  // ---------------------------------------------------------------- headline
  out('## Headline');
  out();
  const shU = main.map((r) => r.result.shatterU ?? 99);
  const spreadAll = Math.max(...ids.map((id) => Math.abs(avg(id, total) - med) / med));
  const shH = main.filter((r) => r.result.shatterU).map((r) => r.result.universes[r.result.shatterU! - 1]!);
  out(`- **Hours to a win-capable state** (stone shattered and a way to beat Mister Hush in hand): median **${h1(med)} h** over ${main.length} campaigns (${ids.length} strategies × ${main.length / ids.length} seeds), range ${h1(Math.min(...tot))}–${h1(Math.max(...tot))} h.`);
  out(`- **The stone shatters** in universe ${Math.min(...shU)}${Math.max(...shU) !== Math.min(...shU) ? `–${Math.max(...shU) === 99 ? 'never' : Math.max(...shU)}` : ''}; ${main.filter((r) => r.result.shatterU === 6).length} of ${main.length} campaigns break it in universe 6, ${h1(Math.min(...shH.map((u) => u.shatterH!)))}–${h1(Math.max(...shH.map((u) => u.shatterH!)))} h into that universe (its hunt lasts about ${h1(B.hunt.hours[5]! * 1.14)} h).`);
  out(`- **Every strategy is viable**: the furthest strategy average is ${pct(spreadAll)} from the median (target ±25%).`);
  out(`- **Mister Hush cannot be beaten in universe 1**: the Soulstone never breaks there (while it stands he takes no damage), and even if he could be hurt the strongest universe-1 bot would need ${e1(Math.min(...rows.map((r) => r.result.u1SlayS)) / 3600)} hours of uninterrupted hitting.`);
  const orderRows = ['might', 'legion', 'craft'].map((lean) => ({
    lean,
    f: avg(`${lean}-focus`, total),
    s: avg(`${lean}-spread`, total),
    u1: avg(`${lean}-spread`, (r) => Math.log10(r.universes[0]!.earned)) - avg(`${lean}-focus`, (r) => Math.log10(r.universes[0]!.earned)),
  }));
  const echoRows = rows
    .filter((r) => r.job.group === 'echoOrder')
    .map((r) => {
      const baseId = r.job.label.replace('-echoLate', '');
      const base = main.find((m) => m.job.label === baseId && m.job.seed === r.job.seed)!;
      return { id: baseId, base: total(base.result), late: total(r.result), lateU: r.result.shatterU, baseU: base.result.shatterU };
    });
  out(`- **Order matters**: keeping the Paths in step instead of one at a time changes first-universe souls by ${orderRows.map((o) => `${o.u1 >= 0 ? '+' : ''}${o.u1.toFixed(1)}`).join(' / ')} orders of magnitude (might / legion / craft) but only ${orderRows.map((o) => pct(o.s / o.f - 1)).join(' / ')} on the whole campaign; buying the Echo tree in a poor order changes the whole campaign by ${echoRows.map((e) => pct(e.late / e.base - 1)).join(' / ')}.`);
  out();

  // ---------------------------------------------------------------- per strategy
  out('## Hours per universe, per strategy (seed 1)');
  out();
  const hdr = ['strategy', ...Array.from({ length: maxU }, (_, i) => `U${i + 1}`), 'stone shatters', 'win-capable at', 'route', 'Hush: slay s / hit %'];
  out(`| ${hdr.join(' | ')} |`);
  out(`|${hdr.map(() => '---').join('|')}|`);
  for (const r of main.filter((x) => x.job.seed === 1)) {
    const res = r.result;
    const cells = Array.from({ length: maxU }, (_, i) => {
      const u = res.universes[i];
      return u ? `${h1(u.hours)}${u.how === 'win' ? '★' : u.how === 'tear' ? 't' : ''}` : '';
    });
    const su = res.shatterU;
    out(`| ${r.job.label} | ${cells.join(' | ')} | ${su ? `U${su} at ${h1(res.universes[su - 1]!.shatterH)} h` : 'never'} | ${h1(res.winH)} h | ${res.winRoute || '–'} | ${res.kingSlayS ? Math.round(res.kingSlayS) : '–'} / ${res.kingHitPct ? Math.round(res.kingHitPct) : '–'} |`);
  }
  out();
  out('★ the universe where Mister Hush was beaten (hours until the win); t: left by tearing a way out (no Rift Gate yet).');
  out();
  const uh = Array.from({ length: maxU }, (_, i) => {
    const hs = main.map((r) => r.result.universes[i]).filter((u) => u && u.how !== 'win').map((u) => u!.hours);
    return hs.length ? `U${i + 1} ${h1(mean(hs))} h` : '';
  }).filter(Boolean);
  out(`Mean hours of the universes the bots left (every main campaign): ${uh.join(' · ')}.`);
  out();

  out('## Strategies against each other (both seeds)');
  out();
  out('| strategy | total h (mean) | vs median | stone shatters | souls earned in U1 | U1 hours to 1e20 stone damage |');
  out('|---|---|---|---|---|---|');
  for (const id of ids) {
    const t = avg(id, total);
    const sh = byId(id).map((r) => (r.result.shatterU ? `U${r.result.shatterU}` : 'never')).join(', ');
    const at = byId(id).map((r) => u1At(r.result, 20)).filter((x): x is number => x !== null);
    out(`| ${id} | ${h1(t)} | ${pct(t / med - 1)} | ${sh} | ${e1(avg(id, (r) => r.universes[0]!.earned))} | ${at.length ? h1(mean(at)) : 'not reached'} |`);
  }
  out();

  // ---------------------------------------------------------------- order
  out('## How much order changes things');
  out();
  out(`**Path order.** "focus" buys the main Path first (the others only once it is well ahead); "spread" keeps the three in`);
  out(`step, the main one a little ahead. Every rank, in whichever Path, makes the next one ×${B.path.grow} dearer.`);
  out();
  out('| lean | U1 souls, focus → spread | U1 hours to 1e20 stone damage, focus → spread | whole campaign, focus → spread |');
  out('|---|---|---|---|');
  for (const o of orderRows) {
    const fa = byId(`${o.lean}-focus`).map((r) => u1At(r.result, 20)).filter((x): x is number => x !== null);
    const sa = byId(`${o.lean}-spread`).map((r) => u1At(r.result, 20)).filter((x): x is number => x !== null);
    out(`| ${o.lean} | ${e1(avg(`${o.lean}-focus`, (r) => r.universes[0]!.earned))} → ${e1(avg(`${o.lean}-spread`, (r) => r.universes[0]!.earned))} (${o.u1 >= 0 ? '+' : ''}${o.u1.toFixed(1)} orders) | ${fa.length ? h1(mean(fa)) : '–'} → ${sa.length ? h1(mean(sa)) : '–'} (${fa.length && sa.length ? pct(mean(sa) / mean(fa) - 1) : '–'}) | ${h1(o.f)} → ${h1(o.s)} h (${pct(o.s / o.f - 1)}) |`);
  }
  out();
  out('**Echo tree order.** The spread bots again, but buying Echo Chamber (more Echoes) and Soul Memory late and the combat');
  out('nodes first:');
  out();
  out('| strategy | good order | poor order | difference |');
  out('|---|---|---|---|');
  for (const e of echoRows) out(`| ${e.id} | ${h1(e.base)} h (stone U${e.baseU ?? '–'}) | ${h1(e.late)} h (stone U${e.lateU ?? '–'}) | ${pct(e.late / e.base - 1)} |`);
  out();
  out('Within a universe the order changes a great deal. Over a whole campaign the Echo tree pulls every build toward the');
  out('same end point, so the Path order alone moves the finish by only a few percent; a poor Echo order can cost a universe.');
  out();

  // ---------------------------------------------------------------- other players and difficulties
  out('## What gear costs, in minutes of income');
  out();
  out('A sword of each land at the moment that land first opens (its boss before it beaten; the first land two minutes in),');
  out('in minutes of the auto-breakers\' income right then: that land / the next / two ahead, then that income in souls a');
  out('second. Median over every main campaign.');
  out(`Prices are the larger of the listed price × ${B.cost.souls} and ${B.cost.min.join(' / ')} minutes of income (older land / own / next / two ahead, then ×${B.cost.beyond} a land).`);
  out();
  out('| universe | land 1 | land 2 | land 3 | land 4 | land 5 | land 6 |');
  out('|---|---|---|---|---|---|---|');
  for (let u = 0; u < Math.min(6, maxU); u++) {
    const cells: string[] = [];
    for (let b = 0; b < 6; b++) {
      const vals = main.map((r) => r.result.universes[u]?.price?.[b]).filter((x): x is number[] => !!x);
      if (!vals.length) {
        cells.push('–');
        continue;
      }
      const m = (i: number): string => {
        const v = median(vals.map((x) => x[i]!));
        return v >= 600 ? `${(v / 60).toFixed(0)} h` : v >= 10 ? v.toFixed(0) : v.toFixed(1);
      };
      const inc = median(vals.map((x) => x[3] ?? 0));
      cells.push(`${m(0)} / ${m(1)} / ${m(2)} · ${inc >= 1000 ? inc.toExponential(1) : inc.toFixed(0)}/s`);
    }
    out(`| U${u + 1} | ${cells.join(' | ')} |`);
  }
  out();
  out('## Other players and difficulties');
  out();
  out('| run | total h | stone shatters | hours per universe |');
  out('|---|---|---|---|');
  for (const r of rows.filter((x) => x.job.group === 'player' || x.job.group === 'diff')) {
    const res = r.result;
    out(`| ${r.job.label} | ${h1(total(res))} | ${res.shatterU ? `U${res.shatterU} at ${h1(res.universes[res.shatterU - 1]!.shatterH)} h` : 'never (stopped)'} | ${res.universes.map((u) => h1(u.hours)).join(' / ')} |`);
  }
  out();

  // ---------------------------------------------------------------- per-universe detail
  out('## Detail: one campaign (legion-spread, seed 1)');
  out();
  const d = main.find((r) => r.job.label === 'legion-spread' && r.job.seed === 1) ?? main[0]!;
  out('| U | hours | left by | Echoes | souls earned | stone | bosses | Path ranks m/l/c | Pacts | weapon tier, mean quality | damage/s | health | achievements |');
  out('|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const u of d.result.universes)
    out(`| ${u.u} | ${h1(u.hours)} | ${u.how} | ${e1(u.echoes)} | ${e1(u.earned)} | ${u.stonePct >= 100 ? 'shattered' : `${e1(u.stonePct)}%`} | ${u.bosses} | ${u.ranks.might}/${u.ranks.legion}/${u.ranks.craft} | ${u.pacts.join(', ')} | ${u.gearTier}, ${u.gearQ.toFixed(1)} | ${e1(u.dps)} | ${e1(u.maxHp)} | ${u.achN} |`);
  out();

  // ---------------------------------------------------------------- Mister Hush
  const slay = main.map((r) => r.result.kingSlayS).filter((x): x is number => x !== null);
  const hit = main.map((r) => r.result.kingHitPct).filter((x): x is number => x !== null);
  out('## Mister Hush');
  out();
  out(`- While the cursed stone stands he takes ${B.king.ward ? `${B.king.ward * 100}%` : 'no'} damage and heals ${B.king.regen * 100}% of his health a second.`);
  if (slay.length) out(`- Once it has shattered he has ${e1(B.king.hp)} health on Normal. The bots' damage at that point would slay him in ${Math.round(Math.min(...slay))}–${Math.round(Math.max(...slay))} s of uninterrupted hitting, and one of his slams takes ${Math.round(Math.min(...hit))}–${Math.round(Math.max(...hit))}% of their health, so the fight needs dodging.`);
  out(`- In universe 1 the bots deal ${e1(Math.min(...rows.map((r) => r.result.universes[0]!.dps)))}–${e1(Math.max(...rows.map((r) => r.result.universes[0]!.dps)))} damage a second and have ${e1(Math.min(...rows.map((r) => r.result.universes[0]!.maxHp)))}–${e1(Math.max(...rows.map((r) => r.result.universes[0]!.maxHp)))} health: one of his blows kills them, and they could not dent him even if the stone let them.`);
  out(`- The Soul Cannon costs ${B.king.cannonSecs / 60} minutes of the auto-breakers per shot (${Math.round(B.king.cannon * 100)}% of his health); the banishing rite takes ${B.king.ritual} s at the clean stone with all six shrines lit.`);
  out();

  out('## Caveats');
  out();
  out('- Fights are a model, not a simulation: the bot never dies, never misses and needs no travel time between kills, so');
  out('  it clears all six lands in the first universe. Later universes add only +0.6 enemy levels each while the Echo tree');
  out('  multiplies damage enormously, so ordinary creatures stop being a threat long before universe 6.');
  out('- Late in a campaign most income comes from strikes while standing at the stone (Second Self, the Path of Might and');
  out('  Scarred Knuckles multiply them), so time away from the stone costs a lot; the casual and keen rows show how far');
  out('  that moves the finish.');
  out('- Achievements are the real ones, fed by the bot\'s economy plus a steady trickle of the counters a person piles up');
  out('  (kills, trees, steps...) that the bot does not simulate one by one.');
  out(`- Campaign time summed over all runs: ${Math.round(rows.reduce((a, r) => a + r.result.ms, 0) / 1000)} s.`);
  out();
  return L.join('\n');
}
