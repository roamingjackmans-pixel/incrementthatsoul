// The save: one Profile (settings, ascension, achievements and the universe in progress) kept on this device.
// A save that fails to load is never wiped: it is moved aside and a fresh one starts.
import { DEFAULT_SETTINGS, PROFILE_VERSION, newProfile } from './ascend';
import type { Profile, Run } from './types';

const KEY = 'its.profile';

export function slotKey(): string {
  try {
    const s = new URLSearchParams(location.search).get('slot');
    return s ? `${KEY}.slot${s}` : KEY;
  } catch {
    return KEY;
  }
}

/** bring an older save up to the current shape */
export function migrate(raw: Partial<Profile>): Profile {
  const base = newProfile();
  const p = { ...base, ...raw } as Profile;
  p.settings = { ...DEFAULT_SETTINGS, ...(raw.settings ?? {}) };
  p.totals = { ...base.totals, ...(raw.totals ?? {}) };
  p.echo ??= {};
  p.ach ??= {};
  p.life ??= {};
  p.wins ??= {};
  p.seen ??= {};
  p.heir ??= [];
  if (p.run) {
    const r = p.run;
    r.enemies ??= [];
    r.shots ??= [];
    r.flags ??= {};
    r.stats ??= {};
    r.echo ??= {};
    r.pacts ??= [];
    r.world.nhp ??= {};
    r.world.used ??= {};
    for (const id in r.players) {
      const pl = r.players[id]!;
      pl.stats ??= {};
      pl.food ??= [];
      pl.eq.offhand ??= null;
    }
  }
  p.v = PROFILE_VERSION;
  return p;
}

/** the universe without the things that are rebuilt on load (enemies, shots) */
export function slimRun(run: Run): Run {
  return { ...run, enemies: [], shots: [] };
}

export function serialize(p: Profile): string {
  return JSON.stringify({ ...p, run: p.run ? slimRun(p.run) : null });
}

export function loadProfile(): Profile {
  let text: string | null = null;
  try {
    text = localStorage.getItem(slotKey());
  } catch {
    return newProfile();
  }
  if (!text) return newProfile();
  try {
    return migrate(JSON.parse(text) as Partial<Profile>);
  } catch {
    try {
      localStorage.setItem(`${slotKey()}.broken.${Date.now()}`, text);
    } catch {
      /* storage full: the broken save stays where it is until the next successful save */
    }
    return newProfile();
  }
}

export function saveProfile(p: Profile): boolean {
  try {
    localStorage.setItem(slotKey(), serialize(p));
    return true;
  } catch {
    return false;
  }
}

export function backupProfile(p: Profile, why: string): void {
  try {
    localStorage.setItem(`${slotKey()}.backup`, JSON.stringify({ why, at: Date.now(), profile: JSON.parse(serialize(p)) as unknown }));
  } catch {
    /* no room for a backup */
  }
}
