// Cloud sync against a stand-in for the account server: a save is never written over another account's progress.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { newProfile } from '../../src/core/ascend';
import { serialize } from '../../src/core/save';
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
    const sync = new CloudSync({ getProfile: () => local, choose, adopt, notify: () => {} });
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
    const sync = new CloudSync({ getProfile: () => local, choose, adopt: vi.fn(), notify: () => {} });
    await sync.start();
    expect(choose).not.toHaveBeenCalled();
    expect(puts.length).toBe(1);
  });
});
