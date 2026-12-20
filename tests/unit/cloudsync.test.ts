// Cloud sync against a stand-in for the account server: a save is never written over another account's progress.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { newProfile } from '../../src/core/ascend';
import { parseBook, serialize, serializeBook, type Book } from '../../src/core/save';
import type { Profile } from '../../src/core/types';

const store = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
});
vi.stubGlobal('location', { search: '', origin: 'http://localhost' });
vi.stubGlobal('window', { addEventListener: () => {} });

const { CloudSync } = await import('../../src/net/sync');

function profile(sec: number, updated: number): Profile {
  const p = newProfile();
  p.totals.sec = sec;
  p.updated = updated;
  return p;
}

const book = (p: Profile): Book => ({ active: 0, updated: p.updated, files: [p, null, null, null, null] });

let puts: unknown[] = [];
function server(user: string, cloud: Profile | null): void {
  puts = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });
    if (url.endsWith('config.json')) return json({});
    if (url.endsWith('/its/me')) return json({ user: { id: user, name: user }, rev: 7, profile: cloud && { v: 1, json: serialize(cloud), updated: cloud.updated, runs: cloud.totals.sec, device: 'other' } });
    if (url.endsWith('/its/profile') && init?.method === 'PUT') {
      puts.push(JSON.parse(String(init.body)));
      return json({ rev: 8 });
    }
    return new Response('{}', { status: 404 });
  });
}

describe('cloud sync', () => {
  beforeEach(() => store.clear());

  it('a different account signed in elsewhere on the site is not overwritten with this device\'s save', async () => {
    // this device last synced with account A; the shared sign-in now belongs to account B, which has its own progress
    store.set('shoallhell.token', 'token-b');
    store.set('its.sync', JSON.stringify({ rev: 3, lastSent: 100, user: { id: 'A', name: 'A' } }));
    server('B', profile(1000, 50));
    const local = profile(500, 200);
    const choose = vi.fn(async () => 'local' as const);
    const adopt = vi.fn();
    const sync = new CloudSync({ getBook: () => book(local), choose, adopt, notify: () => {} });
    await sync.start();
    // the player is asked which save to keep, as on any first sync with an account
    expect(choose).toHaveBeenCalledTimes(1);
    expect(puts.length).toBe(1);
  });

  it('the same account carries on as before', async () => {
    store.set('shoallhell.token', 'token-a');
    store.set('its.sync', JSON.stringify({ rev: 3, lastSent: 100, user: { id: 'A', name: 'A' } }));
    server('A', profile(400, 100));
    const local = profile(500, 200);
    const choose = vi.fn(async () => 'local' as const);
    const sync = new CloudSync({ getBook: () => book(local), choose, adopt: vi.fn(), notify: () => {} });
    await sync.start();
    expect(choose).not.toHaveBeenCalled();
    expect(puts.length).toBe(1);
  });

  it('carries all five save files, and an account that still holds a single save gets it as save 1', async () => {
    const { pack, unpack } = await import('../../src/net/sync');
    const a = profile(300, 10);
    a.name = 'First';
    a.salt = 5;
    const c = profile(900, 30);
    c.name = 'Third';
    c.salt = 6;
    const b: Book = { active: 2, updated: 40, files: [a, null, c, null, null] };
    const packed = await pack(b);
    expect(packed.v).toBe(2);
    expect(packed.runs).toBe(1200);
    expect(packed.updated).toBe(40);
    const back = await unpack(packed);
    expect(back.active).toBe(2);
    expect(back.files.map((p) => p?.name ?? null)).toEqual(['First', null, 'Third', null, null]);
    expect(JSON.parse(serializeBook(back))).toEqual(JSON.parse(serializeBook(b)));
    const old = parseBook(serialize(a));
    expect(old.active).toBe(0);
    expect(old.files[0]?.name).toBe('First');
    expect(old.files.slice(1)).toEqual([null, null, null, null]);
  });
});
