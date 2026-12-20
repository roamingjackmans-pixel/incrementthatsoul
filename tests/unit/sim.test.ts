import { describe, expect, it } from 'vitest';
import { met } from '../../src/core/achievements';
import { addPlayer, echoGain, flee, newProfile, newRun, recordWin, startUniverse } from '../../src/core/ascend';
import { addSouls, sps } from '../../src/core/economy';
import { idleStep, spawnEnemy, step } from '../../src/core/sim';
import type { Input, Intent, Run } from '../../src/core/types';
import { C } from '../../src/core/world';
import { B } from '../../src/data/balance';
import { ACHIEVEMENTS } from '../../src/data/achievements';
import { DIFFS } from '../../src/data/economy';

const DT = 1 / 60;
const fresh = (seed: number, universe = 1): Run => newRun({ seed, universe, diff: 4, echo: {}, achN: 0, hostId: 'me', name: 'Me', look: 0 });
const idle = (): Input => ({ mx: 0, my: 0, ax: 1, ay: 0, atk: false, sprint: false });

/** twenty seconds of a scripted session: walking, swinging, striking, buying, a spawned fight */
function play(seed: number): Run {
  const run = fresh(seed);
  addPlayer(run, 'g2', 'Two', 1);
  run.flags.debug = 1;
  for (let i = 0; i < 1200; i++) {
    const a = i * 0.05;
    const inputs: Record<string, Input> = {
      me: { mx: Math.cos(a), my: Math.sin(a * 0.7), ax: Math.cos(a), ay: Math.sin(a), atk: i % 40 < 20, sprint: i % 300 < 60 },
      g2: { mx: -Math.sin(a), my: 0.3, ax: 0, ay: 1, atk: i % 50 < 10, sprint: false },
    };
    const intents: [string, Intent][] = [];
    if (i === 5) intents.push(['me', { t: 'debug', k: 'souls', n: 5000 }]);
    if (i % 30 === 0) intents.push(['me', { t: 'strike' }], ['g2', { t: 'strike' }]);
    if (i === 60) intents.push(['me', { t: 'gen', id: 'sprite', n: 5 }], ['g2', { t: 'gen', id: 'imp', n: 1 }]);
    if (i === 200) intents.push(['me', { t: 'debug', k: 'spawn', n: 0 }], ['me', { t: 'debug', k: 'spawn', n: 1 }]);
    if (i === 400) intents.push(['g2', { t: 'dodge', x: 1, y: 0 }], ['me', { t: 'skill' }]);
    step(run, inputs, intents, DT);
  }
  return run;
}

describe('the rules step', () => {
  it('gives exactly the same universe for the same seed and the same inputs', () => {
    const a = JSON.stringify(play(31337));
    const b = JSON.stringify(play(31337));
    expect(a).toBe(b);
    expect(JSON.stringify(play(31338))).not.toBe(a);
  });

  it('a universe left behind does not count toward the next one\'s timing feats', () => {
    const strikeBurst = (run: Run, n: number): void => {
      const p = run.players.me!;
      p.x = C + 0.5;
      p.y = C + 2;
      for (let i = 0; i < n; i++) step(run, { me: idle() }, [['me', { t: 'strike' }]], DT);
    };
    const first = fresh(4001);
    first.t = 5000;
    strikeBurst(first, 20);
    expect(first.players.me!.stats.cps).toBeGreaterThanOrEqual(15);
    const next = fresh(4002, 2);
    strikeBurst(next, 2);
    expect(next.players.me!.stats.cps).toBe(2);
  });
});

describe('Mister Hush', () => {
  it('takes no damage while the cursed stone stands, and can be killed once it is clean', () => {
    const run = fresh(777);
    run.flags.debug = 1;
    run.flags.god = 1;
    const p = run.players.me!;
    expect(run.clean).toBe(0);
    const king = spawnEnemy(run, 'king', p.x + 1.2, p.y, 5)!;
    expect(king.hp).toBe(B.king.hp * DIFFS[4]!.hp);
    // swinging at him for ten seconds, and the debug kill, do nothing
    for (let i = 0; i < 600; i++) step(run, { me: { ...idle(), ax: 1, atk: true } }, i === 10 ? [['me', { t: 'debug', k: 'kill' }]] : [], DT);
    expect(run.enemies.find((e) => e.k === 'king')!.hp).toBe(king.mhp);
    expect(p.stats.wardHits).toBeGreaterThan(0);
    expect(run.won).toBe('');
    addSouls(run, B.stone.hp, true);
    expect(run.clean).toBe(1);
    step(run, { me: idle() }, [['me', { t: 'debug', k: 'kill' }]], DT);
    expect(run.enemies.some((e) => e.k === 'king')).toBe(false);
    expect(run.won).toBe('slay');
    expect(run.king).toBe(2);
  });

  it('catches the universe only when every player who is here has fallen to him', () => {
    const run = fresh(2468);
    addPlayer(run, 'g2', 'Two', 1);
    addPlayer(run, 'g3', 'Away', 2).on = 0;
    // the raids that would all fire at once are not what this is about (a raider's hit is not Mister Hush's)
    run.raids = B.hunt.raids.length;
    run.hunt = 1;
    step(run, {}, [], DT);
    expect(run.king).toBe(1);
    const king = run.enemies.find((e) => e.k === 'king')!;
    expect(king).toBeDefined();
    const me = run.players.me!;
    const g2 = run.players.g2!;
    me.x = king.x - 1.5;
    me.y = king.y;
    g2.x = king.x + 1.5;
    g2.y = king.y + 0.5;
    let firstDown = -1;
    for (let i = 0; i < 60 * 40 && !run.flags.caught; i++) {
      for (const p of [me, g2]) {
        if (p.dead > 0) continue;
        p.inv = 0;
        p.hp = Math.min(p.hp, 1);
      }
      step(run, { me: idle(), g2: idle() }, [], DT);
      const down = [me, g2].filter((p) => p.dead > 0).length;
      if (down === 1 && firstDown < 0) firstDown = i;
      // one of the two still standing: not caught
      if (down < 2) expect(run.flags.caught ?? 0).toBe(0);
    }
    expect(run.flags.caught).toBe(1);
    expect(me.dead > 0 && g2.dead > 0).toBe(true);
    expect(me.stats.kingDeaths! + g2.stats.kingDeaths!).toBeGreaterThanOrEqual(2);
  });

  it('never catches anyone once the stone is clean', () => {
    const run = fresh(1357);
    addSouls(run, B.stone.hp, true);
    step(run, {}, [], DT);
    const king = run.enemies.find((e) => e.k === 'king')!;
    expect(king).toBeDefined();
    const me = run.players.me!;
    me.x = king.x - 1.5;
    me.y = king.y;
    let died = false;
    for (let i = 0; i < 60 * 30 && !died; i++) {
      if (me.dead <= 0) {
        me.inv = 0;
        me.hp = Math.min(me.hp, 1);
      }
      step(run, { me: idle() }, [], DT);
      died = me.dead > 0;
    }
    expect(died).toBe(true);
    expect(run.flags.caught ?? 0).toBe(0);
  });

  it('never arrives while the game is hidden', () => {
    const run = fresh(99);
    run.gens = { imp: 10 };
    run.hunt = 0.9;
    const souls = sps(run) * 3600;
    idleStep(run, 3600 * 50);
    expect(run.hunt).toBeLessThan(1);
    expect(run.king).toBe(0);
    expect(run.souls).toBeGreaterThan(souls);
  });
});

describe('universes', () => {
  it('fleeing banks the Echoes and the next universe starts the stone over', () => {
    const profile = newProfile();
    const run = startUniverse(profile, 'me', 1, 555);
    addSouls(run, 1e20, true);
    run.bosses.bramblehide = 1;
    expect(run.stone).toBe(1e20);
    const gain = echoGain(run, 'rift');
    expect(gain).toBeGreaterThan(0);
    expect(echoGain(run, 'tear')).toBe(Math.floor(gain * 0.6 + 1e-9) || Math.floor(gain * 0.6));
    expect(echoGain(run, 'caught')).toBeLessThan(echoGain(run, 'tear'));
    expect(flee(profile, 'me', 'rift')).toBe(gain);
    expect(profile.echoes).toBe(gain);
    expect(profile.echoTotal).toBe(gain);
    expect(profile.universes).toBe(1);
    expect(profile.run).toBeNull();
    profile.echo.memory = 2;
    const next = startUniverse(profile, 'me', 2);
    expect(profile.run).toBe(next);
    expect(next.universe).toBe(2);
    expect(next.stone).toBe(0);
    expect(next.earned).toBe(0);
    expect(next.clean).toBe(0);
    expect(next.hunt).toBe(0);
    expect(next.echo).toEqual({ memory: 2 });
    expect(next.seed).not.toBe(run.seed);
  });

  it('a universe that earned too little is worth no Echoes', () => {
    const run = fresh(1);
    addSouls(run, B.echo.base / 2, true);
    expect(echoGain(run, 'rift')).toBe(0);
  });

  it('a win on a harder difficulty counts for every easier one', () => {
    const profile = newProfile();
    const run = fresh(8080);
    run.diff = 6;
    run.won = 'slay';
    recordWin(profile, run);
    expect(profile.wins.slay).toBe(7);
    const anyWin = (d: number): boolean => met(ACHIEVEMENTS.find((a) => a.id === `win_any_${d}`)!.c, profile, null);
    for (let d = 0; d <= 6; d++) expect(anyWin(d), `difficulty ${d}`).toBe(true);
    expect(anyWin(7)).toBe(false);
    // an easier win later does not take it away
    const easy = fresh(8081);
    easy.diff = 1;
    easy.won = 'slay';
    recordWin(profile, easy);
    expect(profile.wins.slay).toBe(7);
    expect(profile.life.wins).toBe(2);
  });
});

describe('crowds', () => {
  it('a full crowd never keeps Mister Hush or a boss away', () => {
    const run = fresh(77);
    for (let i = 0; run.enemies.length < 90 && i < 200; i++) spawnEnemy(run, 'slime', C + 30 + (i % 10), C + 30 + Math.floor(i / 10), 1);
    expect(run.enemies.length).toBe(90);
    expect(spawnEnemy(run, 'slime', C + 40, C + 40, 1)).toBeNull();
    expect(spawnEnemy(run, 'king', C + 20, C - 6, 5, { raid: true })).not.toBeNull();
    expect(spawnEnemy(run, 'bramblehide', C + 25, C - 6, 1)).not.toBeNull();
  });
});
