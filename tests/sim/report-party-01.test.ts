import { expect, it } from 'vitest';
import { partyCheck } from './party';

// A bigger team must not make the world easy, nor a fair fight hopeless (B.party): one player on Normal and four on
// Normal beat each land's lair boss in that land's gear; four on Impossible do not beat it, or are far slower; and one
// player still in the last land's gear (about ten levels under the boss) loses (see tests/sim/party.ts, B.level). Rolling
// matters: a player who only sidesteps takes at least half again the damage of one who rolls (B.atk).
for (const land of [0, 1]) {
  it(`party scaling holds at land ${land}`, () => {
    const r = partyCheck(land);
    for (const s of [...r.solo, ...r.four]) expect(s.won, `${s.n} on Normal, seed ${s.seed}`).toBe(true);
    for (const s of r.solo) expect(s.t, `one on Normal, seed ${s.seed}`).toBeLessThanOrEqual(240);
    const slowest = Math.max(...r.solo.map((s) => s.t));
    for (const f of r.imp4) expect(f.won && f.t < slowest * 4, `four on Impossible, seed ${f.seed}: ${f.t} s`).toBe(false);
    for (const u of r.under) expect(u.won, `one in the last land's gear, seed ${u.seed}`).toBe(false);
    const hurt = (rs: { hurt?: number }[]): number => rs.reduce((t, x) => t + (x.hurt ?? 0), 0);
    expect(hurt(r.walk), `sidestepping (${hurt(r.walk)} bars) against rolling (${hurt(r.solo)})`).toBeGreaterThanOrEqual(hurt(r.solo) * 1.5);
  });
}
