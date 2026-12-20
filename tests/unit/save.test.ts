import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { newProfile, startUniverse } from '../../src/core/ascend';
import { loadProfile, migrate, saveProfile, serialize, slimRun } from '../../src/core/save';
import { spawnEnemy } from '../../src/core/sim';
import type { Profile } from '../../src/core/types';

/** a tiny in-memory localStorage */
class MemoryStorage {
  data = new Map<string, string>();
  full = false;
  getItem(k: string): string | null {
    return this.data.has(k) ? this.data.get(k)! : null;
  }
  setItem(k: string, v: string): void {
    if (this.full) throw new Error('QuotaExceededError');
    this.data.set(k, String(v));
  }
  removeItem(k: string): void {
    this.data.delete(k);
  }
  get length(): number {
    return this.data.size;
  }
  key(i: number): string | null {
    return [...this.data.keys()][i] ?? null;
  }
  clear(): void {
    this.data.clear();
  }
}

const g = globalThis as unknown as { localStorage?: MemoryStorage };
let store: MemoryStorage;
beforeEach(() => {
  store = new MemoryStorage();
  g.localStorage = store;
});
afterEach(() => {
  delete g.localStorage;
});

function played(): Profile {
  const p = newProfile();
  p.name = 'Tester';
  p.echoes = 12;
  p.echo = { memory: 3 };
  p.ach = { first_strike: 1 };
  const run = startUniverse(p, 'me', 2, 4242);
  run.souls = 1234.5;
  run.gens = { sprite: 10, imp: 2 };
  run.ups = ['sprite_0', '@might'];
  run.world.pieces['100'] = { id: 'bench', hp: 300 };
  spawnEnemy(run, 'slime', run.players.me!.x + 5, run.players.me!.y, 0);
  return p;
}

describe('save', () => {
  it('round-trips through serialize and migrate (enemies and shots are rebuilt on load)', () => {
    const p = played();
    expect(p.run!.enemies.length).toBe(1);
    const back = migrate(JSON.parse(serialize(p)) as Partial<Profile>);
    expect(back).toEqual({ ...p, run: slimRun(p.run!) });
    expect(back.run!.enemies).toEqual([]);
    // plain JSON all the way down: a second trip changes nothing
    expect(JSON.parse(serialize(back))).toEqual(JSON.parse(serialize(p)));
  });

  it('brings an old, partial save up to the current shape', () => {
    const p = played();
    const raw = JSON.parse(serialize(p)) as Record<string, unknown> & { run: Record<string, unknown> };
    delete raw.echo;
    delete raw.heir;
    delete raw.seen;
    delete raw.settings;
    raw.totals = { runs: 3 };
    delete raw.run.flags;
    delete raw.run.pacts;
    delete raw.run.enemies;
    delete (raw.run.world as Record<string, unknown>).nhp;
    const me = (raw.run.players as Record<string, Record<string, unknown>>).me!;
    delete me.food;
    delete me.stats;
    delete (me.eq as Record<string, unknown>).offhand;
    const m = migrate(raw as unknown as Partial<Profile>);
    expect(m.v).toBe(newProfile().v);
    expect(m.echo).toEqual({});
    expect(m.heir).toEqual([]);
    expect(m.settings).toEqual(newProfile().settings);
    expect(m.totals).toEqual({ runs: 3, sec: 0 });
    expect(m.name).toBe('Tester');
    expect(m.run!.flags).toEqual({});
    expect(m.run!.pacts).toEqual([]);
    expect(m.run!.enemies).toEqual([]);
    expect(m.run!.world.nhp).toEqual({});
    expect(m.run!.players.me!.food).toEqual([]);
    expect(m.run!.players.me!.eq.offhand).toBeNull();
  });

  it('loads what it saved', () => {
    const p = played();
    expect(saveProfile(p)).toBe(true);
    expect(loadProfile()).toEqual({ ...p, run: slimRun(p.run!) });
  });

  it('starts fresh when there is no save, or no storage at all', () => {
    expect(loadProfile()).toEqual(newProfile());
    delete g.localStorage;
    expect(loadProfile()).toEqual(newProfile());
    expect(saveProfile(newProfile())).toBe(false);
  });

  it('moves a broken save aside and never wipes it', () => {
    store.setItem('its.profile', '{"name":"Half a save", "run": {');
    const p = loadProfile();
    expect(p).toEqual(newProfile());
    // the original is still where it was, and a copy waits under a .broken key
    expect(store.getItem('its.profile')).toBe('{"name":"Half a save", "run": {');
    const broken = [...store.data.keys()].filter((k) => k.startsWith('its.profile.broken.'));
    expect(broken).toHaveLength(1);
    expect(store.getItem(broken[0]!)).toBe('{"name":"Half a save", "run": {');
  });

  it('a save whose universe is missing its world is also moved aside rather than crashing', () => {
    store.setItem('its.profile', JSON.stringify({ name: 'Odd', run: { players: {} } }));
    expect(loadProfile()).toEqual(newProfile());
    expect([...store.data.keys()].some((k) => k.startsWith('its.profile.broken.'))).toBe(true);
  });

  it('keeps the broken save in place when there is no room to copy it', () => {
    store.setItem('its.profile', 'not json');
    store.full = true;
    expect(loadProfile()).toEqual(newProfile());
    expect(store.getItem('its.profile')).toBe('not json');
  });
});

describe('save files', () => {
  it('keeps five saves apart; save 1 is where the single save always was', async () => {
    const save = await import('../../src/core/save');
    store.clear();
    const a = newProfile();
    a.name = 'One';
    a.updated = 5;
    expect(save.saveProfile(a, 0)).toBe(true);
    const c = newProfile();
    c.name = 'Three';
    c.updated = 9;
    save.saveProfile(c, 2);
    expect(store.getItem('its.profile')).toContain('"One"');
    expect(save.loadProfile(2).name).toBe('Three');
    expect(save.hasFile(1)).toBe(false);
    save.setActiveFile(2);
    expect(save.loadProfile().name).toBe('Three');
    const b = save.loadBook();
    expect(b.active).toBe(2);
    expect(b.files.map((p) => p?.name ?? null)).toEqual(['One', null, 'Three', null, null]);
    const before = b.updated;
    save.eraseFile(2, before + 100);
    expect(save.hasFile(2)).toBe(false);
    expect(save.loadBook().updated).toBeGreaterThan(before);
    expect(save.loadProfile(0).name).toBe('One');
  });

  it('every save grows its own worlds', () => {
    const seeds = new Set<number>();
    for (let salt = 1; salt <= 50; salt++) {
      const p = newProfile();
      p.salt = salt * 7919;
      seeds.add(startUniverse(p, 'me', 1).seed);
    }
    expect(seeds.size).toBe(50);
    // an old save is given a salt of its own when it loads
    expect(migrate({ ...newProfile(), salt: undefined, updated: 123456 } as never).salt).not.toBe(0);
  });
});
