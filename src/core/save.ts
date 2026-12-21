// The saves: up to five save files on this device, each a whole game of its own (settings, ascension, achievements
// and the universe in progress). File 1 lives where the single save always did, so old saves are simply save 1.
// A save that fails to load is never wiped: it is moved aside and a fresh one starts.
import { DEFAULT_SETTINGS, PROFILE_VERSION, newProfile } from './ascend';
import { asLook } from '../data/looks';
import { hash32 } from './rng';
import type { Profile, Run } from './types';

const KEY = 'its.profile';
export const FILES = 5;

export function slotKey(): string {
  try {
    const s = new URLSearchParams(location.search).get('slot');
    return s ? `${KEY}.slot${s}` : KEY;
  } catch {
    return KEY;
  }
}

/** where save file n (0–4) is kept */
export function fileKey(n: number): string {
  return n === 0 ? slotKey() : `${slotKey()}.file${n + 1}`;
}

/** which file is in use, and when any file last changed (so an erased file counts as a change) */
export interface FilesMeta {
  active: number;
  updated: number;
}

const metaKey = (): string => `${slotKey()}.files`;

export function filesMeta(): FilesMeta {
  try {
    const m = JSON.parse(localStorage.getItem(metaKey()) ?? 'null') as Partial<FilesMeta> | null;
    const active = Math.max(0, Math.min(FILES - 1, Math.floor(Number(m?.active ?? 0)) || 0));
    return { active, updated: Number(m?.updated ?? 0) || 0 };
  } catch {
    return { active: 0, updated: 0 };
  }
}

function writeMeta(m: FilesMeta): void {
  try {
    localStorage.setItem(metaKey(), JSON.stringify(m));
  } catch {
    /* storage full: the active file goes back to save 1 next time */
  }
}

export function setActiveFile(n: number): void {
  writeMeta({ ...filesMeta(), active: n });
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
  // version 4: the map's fog (a world played before it starts seen around what was already found)
  p.fog ??= {};
  p.split = p.split ? 1 : 0;
  // version 3: a look is a whole character (older saves had one of eight preset numbers)
  p.look = asLook(p.look);
  // version 2: every save has its own world salt (older saves get one from when they were made)
  if (!p.salt && (p.updated || p.totals.sec)) p.salt = hash32(((p.updated % 0xffffffff) ^ Math.floor(p.totals.sec)) >>> 0) || 1;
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
    // version 3: a Map Table may carry a chart (Piece.m); older pieces simply have none
    // version 4: axes and pickaxes are items; a hand-bar `{ k: 'tool' }` slot becomes one of the camp's tier (pack.ts
    // ensurePlayer, which runs on every step, so a guest's world from an older host is fixed too)
    r.v = Math.max(r.v ?? 0, 4);
    for (const id in r.players) {
      const pl = r.players[id]!;
      pl.stats ??= {};
      pl.food ??= [];
      pl.eq.offhand ??= null;
      pl.look = asLook(pl.look);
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

export function hasFile(n: number): boolean {
  try {
    return !!localStorage.getItem(fileKey(n));
  } catch {
    return false;
  }
}

/** save file n (the active one when not given); a fresh profile when it is empty or broken */
export function loadProfile(n = filesMeta().active): Profile {
  let text: string | null = null;
  try {
    text = localStorage.getItem(fileKey(n));
  } catch {
    return newProfile();
  }
  if (!text) return newProfile();
  try {
    return migrate(JSON.parse(text) as Partial<Profile>);
  } catch {
    try {
      localStorage.setItem(`${fileKey(n)}.broken.${Date.now()}`, text);
    } catch {
      /* storage full: the broken save stays where it is until the next successful save */
    }
    return newProfile();
  }
}

export function saveProfile(p: Profile, n = filesMeta().active): boolean {
  try {
    localStorage.setItem(fileKey(n), serialize(p));
  } catch {
    return false;
  }
  const m = filesMeta();
  writeMeta({ ...m, updated: Math.max(m.updated, p.updated) });
  return true;
}

/** erase one save file for good */
export function eraseFile(n: number, now = Date.now()): void {
  try {
    localStorage.removeItem(fileKey(n));
  } catch {
    /* nothing to erase */
  }
  const m = filesMeta();
  writeMeta({ ...m, updated: Math.max(m.updated + 1, now) });
}

export function backupProfile(p: Profile, why: string): void {
  try {
    localStorage.setItem(`${slotKey()}.backup`, JSON.stringify({ why, at: Date.now(), profile: JSON.parse(serialize(p)) as unknown }));
  } catch {
    /* no room for a backup */
  }
}

// ------------------------------------------------------------------ all five files together (what the cloud keeps)

export interface Book {
  active: number;
  /** when any file last changed */
  updated: number;
  files: (Profile | null)[];
}

export function loadBook(): Book {
  const m = filesMeta();
  const files: (Profile | null)[] = [];
  let newest = 0;
  for (let n = 0; n < FILES; n++) {
    const p = hasFile(n) ? loadProfile(n) : null;
    files.push(p);
    if (p) newest = Math.max(newest, p.updated);
  }
  return { active: m.active, updated: Math.max(m.updated, newest), files };
}

/** write every file of a book to this device (empty ones are removed) */
export function saveBook(b: Book): void {
  for (let n = 0; n < FILES; n++) {
    const p = b.files[n];
    try {
      if (p) localStorage.setItem(fileKey(n), serialize(p));
      else localStorage.removeItem(fileKey(n));
    } catch {
      /* storage full */
    }
  }
  writeMeta({ active: b.active, updated: b.updated });
}

/** seconds played across every file (the save with more play behind it wins a first sync) */
export function bookSec(b: Book): number {
  let s = 0;
  for (const p of b.files) s += p?.totals.sec ?? 0;
  return s;
}

export function serializeBook(b: Book): string {
  return JSON.stringify({ book: 1, active: b.active, updated: b.updated, files: b.files.map((p) => (p ? (JSON.parse(serialize(p)) as unknown) : null)) });
}

/** a book from the cloud; an account that still holds a single save (from before there were files) gets it as save 1 */
export function parseBook(json: string): Book {
  const raw = JSON.parse(json) as { book?: number; active?: number; updated?: number; files?: (Partial<Profile> | null)[] } & Partial<Profile>;
  if (raw.book && Array.isArray(raw.files)) {
    const files: (Profile | null)[] = [];
    for (let n = 0; n < FILES; n++) {
      const f = raw.files[n];
      files.push(f ? migrate(f) : null);
    }
    const active = Math.max(0, Math.min(FILES - 1, Math.floor(Number(raw.active ?? 0)) || 0));
    return { active, updated: Number(raw.updated ?? 0) || Math.max(0, ...files.map((p) => p?.updated ?? 0)), files };
  }
  const p = migrate(raw);
  return { active: 0, updated: p.updated, files: [p, null, null, null, null] };
}

export function backupBook(b: Book, why: string): void {
  try {
    localStorage.setItem(`${slotKey()}.backup`, JSON.stringify({ why, at: Date.now(), book: JSON.parse(serializeBook(b)) as unknown }));
  } catch {
    /* no room for a backup */
  }
}
