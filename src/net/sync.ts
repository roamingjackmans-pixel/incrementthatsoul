// Cloud sync (game id `its`): play anywhere, offline or not; the save is always written on the device first. When you're signed in
// and online, it goes up to your Shoallhell account a moment after it changes, and when you come back online.
// All five save files travel together. Opening the game on another device brings down whichever set is newer. If two devices both played, the newer save
// wins and the other is kept on this device as a backup, so nothing is ever lost.
import { bookSec, parseBook, serializeBook, type Book } from '../core/save';
import { Api, ApiError, getToken, setToken, type CloudSave, type User } from './api';

export type SyncStatus = 'signed-out' | 'syncing' | 'synced' | 'waiting' | 'offline' | 'unavailable' | 'error';

const DEVICE_KEY = 'its.device';
const STATE_KEY = 'its.sync';

function deviceId(): string {
  try {
    let d = localStorage.getItem(DEVICE_KEY);
    if (!d) {
      d = Math.random().toString(36).slice(2, 10);
      localStorage.setItem(DEVICE_KEY, d);
    }
    return d;
  } catch {
    return 'device';
  }
}

async function gzip(text: string): Promise<string | null> {
  try {
    if (typeof CompressionStream === 'undefined') return null;
    const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
    const buf = new Uint8Array(await new Response(stream).arrayBuffer());
    let bin = '';
    for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    return btoa(bin);
  } catch {
    return null;
  }
}

async function gunzip(b64: string): Promise<string> {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return await new Response(stream).text();
}

export async function pack(b: Book): Promise<CloudSave> {
  const json = serializeBook(b);
  const z = await gzip(json);
  return { v: 2, ...(z ? { z } : { json }), updated: b.updated, runs: bookSec(b), device: deviceId() };
}

export async function unpack(c: CloudSave): Promise<Book> {
  const json = c.z ? await gunzip(c.z) : (c.json ?? '{}');
  return parseBook(json);
}

export interface SyncHost {
  /** every save file on this device, as it stands now */
  getBook(): Book;
  /** first sync of this device with an account when both have progress: which save to keep? */
  choose(local: { runs: number; updated: number }, cloud: { runs: number; updated: number }): Promise<'local' | 'cloud'>;
  /** replace the local saves with newer ones from the cloud (the current ones are backed up first) */
  adopt(b: Book, why: string): void;
  notify(status: SyncStatus): void;
}

export class CloudSync {
  user: User | null = null;
  status: SyncStatus = 'signed-out';
  private rev = 0;
  /** the account rev and lastSent belong to (one sign-in is shared by every game on the site, so it can change under us) */
  private owner = '';
  private dirty = false;
  private timer = 0;
  private busy = false;
  private host: SyncHost;
  /** the last save we know the cloud has (so unchanged saves aren't re-sent) */
  private lastSent = 0;
  private lastPush = 0;
  /** a sync was asked for while one was running: run again straight after */
  private again = false;
  private againPull = false;
  /** the game is closing: send with keepalive */
  private leaving = false;
  /** resolves once the first check with the account is done (or failed), so a run isn't resumed from a stale copy */
  ready: Promise<void>;
  settled = false;
  private resolveReady: () => void = () => {};

  constructor(host: SyncHost) {
    this.host = host;
    this.ready = new Promise((r) => (this.resolveReady = r));
    try {
      const s = JSON.parse(localStorage.getItem(STATE_KEY) ?? '{}') as { rev?: number; lastSent?: number; user?: User; owner?: string };
      this.rev = s.rev ?? 0;
      this.lastSent = s.lastSent ?? 0;
      this.user = s.user ?? null;
      this.owner = s.owner ?? s.user?.id ?? '';
    } catch {
      /* fresh */
    }
    window.addEventListener('online', () => void this.syncNow());
    window.addEventListener('offline', () => this.set('offline'));
  }

  private remember(): void {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify({ rev: this.rev, lastSent: this.lastSent, user: this.user, owner: this.owner }));
    } catch {
      /* fine */
    }
  }

  private set(s: SyncStatus): void {
    this.status = getToken() ? s : 'signed-out';
    this.host.notify(this.status);
  }

  /** signed in (from the account panel): remembered on this device straight away, before any sync */
  setUser(user: User): void {
    this.user = user;
    this.remember();
  }

  get signedIn(): boolean {
    return !!getToken();
  }

  /** at start-up and on sign-in: pull, compare, and push or adopt */
  async start(): Promise<void> {
    try {
      if (!getToken()) {
        this.set('signed-out');
        return;
      }
      await this.syncNow(true);
    } finally {
      this.settled = true;
      this.resolveReady();
    }
  }

  /** the game is being hidden or closed: send the latest save now, in a way that survives the page closing */
  flush(): void {
    if (!getToken()) return;
    this.leaving = true;
    clearTimeout(this.timer);
    void this.syncNow();
  }

  /** the save changed: push it soon */
  markDirty(): void {
    if (!getToken()) return;
    this.dirty = true;
    if (this.status === 'synced') this.set('waiting');
    // at most about every 15 seconds while playing (runs ending and the app hiding push straight away), so a run
    // started on one device can be carried on on another
    const wait = Math.max(4000, 15000 - (Date.now() - this.lastPush));
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.syncNow(), wait) as unknown as number;
  }

  async syncNow(pull = false): Promise<void> {
    if (!getToken()) return;
    if (this.busy) {
      this.again = true;
      this.againPull ||= pull;
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      this.set('offline');
      return;
    }
    this.busy = true;
    this.set('syncing');
    try {
      const local = this.host.getBook();
      const localSec = bookSec(local);
      if (pull || this.rev === 0) {
        const me = await Api.itsMe();
        // another account than the one this device last synced with: treat it as a first sync (never push over it)
        if (me.user && me.user.id !== this.owner) {
          this.owner = me.user.id;
          this.lastSent = 0;
        }
        this.user = me.user;
        this.rev = me.rev;
        // the sign-in is kept even if this sync goes no further
        this.remember();
        const first = this.lastSent === 0;
        if (me.profile && first && localSec > 0 && me.profile.runs > 0 && me.profile.updated !== local.updated) {
          // this device and the account both have progress: the player decides, and the other copy is kept as a backup
          const keep = await this.host.choose({ runs: localSec, updated: local.updated }, { runs: me.profile.runs, updated: me.profile.updated });
          if (keep === 'cloud') {
            const p = await unpack(me.profile);
            this.lastSent = me.profile.updated;
            this.remember();
            this.host.adopt(p, 'the save from your account');
            this.dirty = false;
            this.set('synced');
            return;
          }
          await this.push(local);
          this.set('synced');
          return;
        }
        if (me.profile && first && localSec === 0 && me.profile.runs > 0) {
          // a fresh device never overwrites real progress
          const p = await unpack(me.profile);
          this.lastSent = me.profile.updated;
          this.remember();
          this.host.adopt(p, 'your save from your account');
          this.dirty = false;
          this.set('synced');
          return;
        }
        if (me.profile && (me.profile.updated ?? 0) > local.updated && (me.profile.updated ?? 0) !== this.lastSent) {
          // the cloud has a newer save (another device played)
          const p = await unpack(me.profile);
          this.lastSent = me.profile.updated;
          this.remember();
          this.host.adopt(p, me.profile.device === deviceId() ? 'your newest save' : 'the save from your other device');
          this.dirty = false;
          this.set('synced');
          return;
        }
        if (me.profile && me.profile.updated === local.updated) {
          this.dirty = false;
          this.lastSent = local.updated;
          this.remember();
          this.set('synced');
          return;
        }
        this.dirty = true;
      }
      if (this.dirty || local.updated !== this.lastSent) await this.push(local);
      this.set('synced');
    } catch (e) {
      const err = e as ApiError;
      if (err.status === 401) {
        setToken(null);
        this.user = null;
        this.remember();
        this.set('signed-out');
      } else if (err.status === 404) this.set('unavailable');
      else if (err.status === 0) this.set('offline');
      else this.set('error');
      if (err.status === 0 || err.status >= 500) {
        clearTimeout(this.timer);
        this.timer = setTimeout(() => void this.syncNow(), 15000) as unknown as number;
      }
    } finally {
      this.busy = false;
      if (this.again) {
        const p = this.againPull;
        this.again = false;
        this.againPull = false;
        void this.syncNow(p);
      } else this.leaving = false;
    }
  }

  private async push(local: Book): Promise<void> {
    const packed = await pack(local);
    this.lastPush = Date.now();
    try {
      const r = await Api.itsSave(packed, this.rev, this.leaving);
      this.rev = r.rev;
      this.lastSent = local.updated;
      this.dirty = false;
      this.remember();
    } catch (e) {
      const err = e as ApiError;
      if (err.status !== 409) throw e;
      // another device saved in between: the newer save wins, the other is kept as a backup on this device
      const theirs = err.body.profile as CloudSave;
      this.rev = Number(err.body.rev ?? this.rev);
      if (theirs && (theirs.updated ?? 0) > local.updated) {
        const p = await unpack(theirs);
        this.lastSent = theirs.updated;
        this.remember();
        this.host.adopt(p, 'the newer save from your other device');
        this.dirty = false;
      } else {
        const r = await Api.itsSave(packed, this.rev);
        this.rev = r.rev;
        this.lastSent = local.updated;
        this.dirty = false;
        this.remember();
      }
    }
  }

  async signIn(email: string, password: string, create: boolean, name?: string): Promise<void> {
    const r = create ? await Api.signup(email, password, name) : await Api.login(email, password);
    setToken(r.token);
    this.user = r.user;
    this.rev = 0;
    this.lastSent = 0;
    this.remember();
    await this.syncNow(true);
  }

  async signOut(): Promise<void> {
    try {
      await this.syncNow();
      await Api.logout();
    } catch {
      /* offline: the token is forgotten here anyway */
    }
    setToken(null);
    this.user = null;
    this.rev = 0;
    this.lastSent = 0;
    this.remember();
    this.set('signed-out');
  }
}

export function statusText(s: SyncStatus): string {
  return {
    'signed-out': 'Not signed in: your save stays on this device',
    syncing: 'Syncing…',
    synced: 'Synced to your account',
    waiting: 'Will sync in a moment',
    offline: 'Offline: saved here, will sync when you\'re back online',
    unavailable: 'Signed in. Cloud saves aren\'t switched on on the server yet: saved on this device',
    error: 'Couldn\'t sync just now: saved here, will try again',
  }[s];
}
