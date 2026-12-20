import { describe, expect, it } from 'vitest';
import { checkAchievements, met, profileValue, progress, runValue } from '../../src/core/achievements';
import { newProfile, startUniverse } from '../../src/core/ascend';
import { ACHIEVEMENTS, KNOWN_STATS, achNum, type AchCat, type Cond } from '../../src/data/achievements';
import { BIOMES, MAT } from '../../src/data/biomes';
import { DIFFS, ECHO, GEN } from '../../src/data/economy';
import { ENEMY } from '../../src/data/enemies';
import { PIECE } from '../../src/data/pieces';

const CATS: AchCat[] = ['Soulstone', 'Combat', 'Crafting', 'Building', 'Exploring', 'Story', 'Ascension', 'Timing', 'Mastery', 'Together'];

/** every simple condition inside a condition */
const leaves = (c: Cond): Exclude<Cond, { all: Cond[] }>[] => ('all' in c ? c.all.flatMap(leaves) : [c]);
const ALL = ACHIEVEMENTS.flatMap((a) => leaves(a.c).map((c) => ({ a, c })));
const keysOf = (kind: 's' | 'lo' | 'r' | 'rlo' | 'p'): string[] => [...new Set(ALL.flatMap(({ c }) => (kind in c ? [(c as unknown as Record<string, string>)[kind]!] : [])))];

// the universe values runValue answers itself (its switch), and the two it reads from the universe's own counters
const RUN_KEYS = ['souls', 'earned', 'sps', 't', 'hunt', 'universe', 'diff', 'gens', 'genKinds', 'ups', 'paths', 'pathMin', 'pacts', 'comfort', 'pieces', 'axe', 'pick', 'forge', 'bosses', 'shrines', 'freed', 'spirits', 'stone', 'clean', 'king', 'won', 'players'];
const RUN_COUNTERS = ['earned10', 'earned60'];
const PROFILE_KEYS = ['universes', 'echoTotal', 'echoes', 'ach', 'winAny', 'winKinds', 'winAll', 'hours', 'echoLevels', 'shattered'];
const BOSSES = BIOMES.map((b) => b.boss);

const runKeyOk = (k: string): boolean => {
  if (k.startsWith('gen:')) return !!GEN[k.slice(4)];
  if (k.startsWith('mat:')) return !!MAT[k.slice(4)];
  if (k.startsWith('path:')) return ['might', 'legion', 'craft'].includes(k.slice(5));
  if (k.startsWith('piece:')) return !!PIECE[k.slice(6)];
  return RUN_KEYS.includes(k) || RUN_COUNTERS.includes(k);
};
const profileKeyOk = (k: string): boolean => {
  if (k.startsWith('win:')) return ['slay', 'banish', 'unmake'].includes(k.slice(4));
  if (k.startsWith('echo:')) return !!ECHO[k.slice(5)];
  return PROFILE_KEYS.includes(k);
};
const statKeyOk = (k: string): boolean => {
  if (!KNOWN_STATS.includes(k)) return false;
  if (k.startsWith('k_')) return !!ENEMY[k.slice(2)] && !ENEMY[k.slice(2)]!.npc;
  if (k.startsWith('bt_') || k.startsWith('ba_')) return BOSSES.includes(k.slice(3));
  if (k.startsWith('b_')) return !!PIECE[k.slice(2)];
  if (k.startsWith('craftQ')) return /^craftQ[0-7]$/.test(k);
  return true;
};

describe('achievement list', () => {
  it('has well over 500 achievements', () => {
    expect(ACHIEVEMENTS.length).toBeGreaterThanOrEqual(520);
  });

  it('has unique, stable-looking ids', () => {
    const ids = ACHIEVEMENTS.map((a) => a.id);
    const dup = ids.filter((id, i) => ids.indexOf(id) !== i);
    expect(dup).toEqual([]);
    expect(ids.filter((id) => !/^[a-z0-9]+(_[a-z0-9]+)*$/.test(id))).toEqual([]);
  });

  it('has unique, hand-chosen names', () => {
    const names = ACHIEVEMENTS.map((a) => a.name.toLowerCase());
    const dup = names.filter((n, i) => names.indexOf(n) !== i);
    expect(dup).toEqual([]);
    expect(ACHIEVEMENTS.filter((a) => !a.name.trim() || a.name.length > 40).map((a) => a.id)).toEqual([]);
    // no "Kills 7" style numbered names; Roman numerals only for a small share
    expect(ACHIEVEMENTS.filter((a) => /\s\d+$/.test(a.name)).map((a) => a.name)).toEqual([]);
    const roman = ACHIEVEMENTS.filter((a) => /\s[IVXLC]+$/.test(a.name));
    expect(roman.length).toBeLessThanOrEqual(ACHIEVEMENTS.length * 0.25);
  });

  it('describes every achievement plainly', () => {
    const bad = ACHIEVEMENTS.filter((a) => a.desc.trim().length < 8 || !/[.!?)]$/.test(a.desc) || /undefined|NaN|Infinity|\de\+?\d/.test(a.desc));
    expect(bad.map((a) => `${a.id}: ${a.desc}`)).toEqual([]);
  });

  it('formats big numbers readably', () => {
    expect(achNum(1)).toBe('1');
    expect(achNum(1000)).toBe('1,000');
    expect(achNum(250000)).toBe('250,000');
    expect(achNum(1e6)).toBe('1 million');
    expect(achNum(2.5e6)).toBe('2.5 million');
    expect(achNum(1e24)).toBe('1 septillion');
    expect(achNum(1e33)).toBe('1 decillion');
    expect(achNum(1e36)).toBe('1,000 decillion');
  });

  it('fills every category, with plenty based on timing', () => {
    const per = Object.fromEntries(CATS.map((c) => [c, 0])) as Record<AchCat, number>;
    for (const a of ACHIEVEMENTS) {
      expect(CATS).toContain(a.cat);
      per[a.cat]++;
    }
    for (const c of CATS) expect(per[c], c).toBeGreaterThanOrEqual(20);
    expect(per.Timing).toBeGreaterThanOrEqual(60);
  });

  it('gets harder and harder, up to the nearly impossible', () => {
    for (const a of ACHIEVEMENTS) expect([1, 2, 3, 4, 5], a.id).toContain(a.tier);
    for (const t of [1, 2, 3, 4]) expect(ACHIEVEMENTS.filter((a) => a.tier === t).length, `tier ${t}`).toBeGreaterThanOrEqual(40);
    expect(ACHIEVEMENTS.filter((a) => a.tier === 5).length).toBeGreaterThanOrEqual(25);
  });

  it('keeps some secrets, but not too many', () => {
    const hidden = ACHIEVEMENTS.filter((a) => a.hidden);
    expect(hidden.length).toBeGreaterThanOrEqual(30);
    expect(hidden.length).toBeLessThanOrEqual(60);
    for (const a of hidden) expect(a.hidden).toBe(1);
  });

  it('only uses sensible thresholds', () => {
    for (const { a, c } of ALL) {
      expect(Number.isFinite(c.n), a.id).toBe(true);
      expect(c.n, a.id).toBeGreaterThanOrEqual('rlo' in c ? 0 : 1);
    }
    // a "no more than" check on the current universe is true the moment it starts, so it must never stand alone
    for (const a of ACHIEVEMENTS) {
      const ls = leaves(a.c);
      if (ls.some((c) => 'rlo' in c)) expect(ls.some((c) => !('rlo' in c)), a.id).toBe(true);
    }
  });
});

describe('achievement counters', () => {
  it('reads only lifetime counters the game keeps', () => {
    const used = [...keysOf('s'), ...keysOf('lo')];
    expect(used.length).toBeGreaterThan(60);
    expect(used.filter((k) => !statKeyOk(k))).toEqual([]);
    // every member of the spelled-out families is a real enemy, boss or piece
    expect(KNOWN_STATS.filter((k) => !statKeyOk(k))).toEqual([]);
    expect(new Set(KNOWN_STATS).size).toBe(KNOWN_STATS.length);
  });

  it('keeps best times as "at most" checks and totals as "at least" checks', () => {
    const isTime = (k: string): boolean => k.startsWith('bt_') || k.startsWith('ba_') || ['kingTime', 'fleeSec', 'winSec', 'winU', 'winT'].includes(k);
    expect(keysOf('lo').filter((k) => !isTime(k))).toEqual([]);
    expect(keysOf('s').filter(isTime)).toEqual([]);
  });

  it('reads only universe and profile values the game can answer', () => {
    const profile = newProfile();
    const run = startUniverse(profile, 'me', 1, 123);
    const rk = [...new Set([...keysOf('r'), ...keysOf('rlo')])];
    expect(rk.filter((k) => !runKeyOk(k))).toEqual([]);
    for (const k of rk) {
      const v = runValue(run, k);
      expect(Number.isFinite(v), k).toBe(true);
      expect(v, k).toBe(k === 'universe' ? 1 : k === 'diff' ? profile.diff : k === 'players' ? 1 : 0);
    }
    const pk = keysOf('p');
    expect(pk.filter((k) => !profileKeyOk(k))).toEqual([]);
    for (const k of pk) expect(profileValue(profile, k), k).toBe(0);
  });

  it('awards nothing on a fresh profile, with or without a universe', () => {
    const blank = newProfile();
    expect(checkAchievements(blank, null, 1)).toEqual([]);
    const profile = newProfile();
    const run = startUniverse(profile, 'me', 1, 123);
    for (const a of ACHIEVEMENTS) {
      expect(met(a.c, profile, run), a.id).toBe(false);
      const pr = progress(a.c, profile, run);
      expect(pr, a.id).toBeGreaterThanOrEqual(0);
      expect(pr, a.id).toBeLessThan(1);
    }
    expect(checkAchievements(profile, run, 1)).toEqual([]);
    expect(Object.keys(profile.ach)).toEqual([]);
  });

  it('awards an achievement once its counter is reached, and only once', () => {
    const profile = newProfile();
    const run = startUniverse(profile, 'me', 1, 123);
    profile.life.strikes = 1;
    const got = checkAchievements(profile, run, 42).map((a) => a.id);
    expect(got).toEqual(['strikes_1']);
    expect(profile.ach.strikes_1).toBe(42);
    expect(checkAchievements(profile, run, 43)).toEqual([]);
    // best times count only once they exist, and lower is better
    profile.life.bt_bramblehide = 61;
    expect(checkAchievements(profile, run, 44).map((a) => a.id)).toEqual([]);
    profile.life.bt_bramblehide = 4;
    expect(checkAchievements(profile, run, 45).map((a) => a.id).sort()).toEqual(['bt_bramblehide_20', 'bt_bramblehide_5', 'bt_bramblehide_60']);
  });
});

describe('winning on each difficulty', () => {
  const NAMES = ['Cozy', 'Gentle', 'Easy', 'Steady', 'Normal', 'Tough', 'Hard', 'Brutal', 'Nightmare', 'Impossible'];
  const find = (key: string, n: number) => ACHIEVEMENTS.filter((a) => 'p' in a.c && a.c.p === key && a.c.n === n);

  it('knows the ten difficulties by name', () => {
    expect(DIFFS.map((d) => d.name)).toEqual(NAMES);
  });

  for (const key of ['win:slay', 'win:banish', 'win:unmake', 'winAny']) {
    it(`has a ladder of ten for ${key}, named by difficulty`, () => {
      for (let d = 0; d < 10; d++) {
        const hit = find(key, d + 1);
        expect(hit.length, `${key} on ${NAMES[d]}`).toBe(1);
        expect(hit[0]!.name).toContain(NAMES[d]!);
        expect(hit[0]!.desc).toContain(NAMES[d]!);
      }
      // harder never easier to earn
      const tiers = Array.from({ length: 10 }, (_, d) => find(key, d + 1)[0]!.tier);
      for (let d = 1; d < 10; d++) expect(tiers[d]!).toBeGreaterThanOrEqual(tiers[d - 1]!);
      expect(tiers[9]).toBe(5);
    });
  }

  it('gives every easier win when a harder one is won', () => {
    const p = newProfile();
    p.wins.banish = 10; // banished on Impossible
    const got = checkAchievements(p, null, 1).map((a) => a.id);
    for (let d = 0; d < 10; d++) {
      expect(got).toContain(`win_banish_${d}`);
      expect(got).toContain(`win_any_${d}`);
      expect(got).not.toContain(`win_slay_${d}`);
    }
    const q = newProfile();
    q.wins.slay = 5; // slain on Normal
    const some = checkAchievements(q, null, 1).map((a) => a.id);
    for (let d = 0; d < 10; d++) expect(some.includes(`win_slay_${d}`)).toBe(d <= 4);
    expect(ACHIEVEMENTS.some((a) => /harder difficulty earns every easier one/.test(a.desc))).toBe(true);
  });

  it('asks for all three endings in the end', () => {
    const p = newProfile();
    p.wins = { slay: 10, banish: 10, unmake: 9 };
    const got = checkAchievements(p, null, 1).map((a) => a.id);
    expect(got).toContain('win_all_4');
    expect(got).not.toContain('win_all_9');
  });
});
