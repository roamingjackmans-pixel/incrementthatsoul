// Co-op over a fake relay: a host Session and a guest Session talk through an in-memory stand-in for src/net/room.ts
// (the Link surface Session uses), with every message delayed 80-200 ms in order, like the real relay under lag.
import { describe, expect, it } from 'vitest';
import { addPlayer, newProfile, startUniverse } from '../../src/core/ascend';
import { Rng } from '../../src/core/rng';
import { spawnEnemy } from '../../src/core/sim';
import type { Input } from '../../src/core/types';
import { C, key } from '../../src/core/world';
import { Session } from '../../src/game/session';
import { PRESETS, lookCode } from '../../src/data/looks';
import type { Link, RoomMember } from '../../src/net/room';

class Relay {
  /** simulated time, seconds */
  now = 0;
  private q: { at: number; n: number; fn: () => void }[] = [];
  private n = 0;
  private rng = new Rng(12345);
  links = new Map<string, FakeLink>();
  hostId = '';
  sent = 0;
  constructor(public lag: [number, number] = [0.08, 0.2]) {}
  get members(): RoomMember[] {
    return [...this.links.values()].map((l) => ({ userId: l.myId, name: l.myId, online: true }));
  }
  /** deliver later, keeping each sender's order (like Link.later) */
  post(from: FakeLink, fn: () => void): void {
    const at = Math.max(from.lagUntil, this.now + this.lag[0] + this.rng.next() * (this.lag[1] - this.lag[0]));
    from.lagUntil = at;
    this.q.push({ at, n: this.n++, fn });
    this.sent++;
  }
  /** run everything due by now */
  deliver(): void {
    this.q.sort((a, b) => a.at - b.at || a.n - b.n);
    while (this.q.length && this.q[0]!.at <= this.now) this.q.shift()!.fn();
  }
  join(link: FakeLink): void {
    this.links.set(link.myId, link);
    for (const l of this.links.values()) l.onMembers?.();
  }
}

/** the parts of Link that Session uses */
class FakeLink {
  code = 'TEST';
  isHost: boolean;
  lagUntil = 0;
  onHostMsg?: (msg: unknown) => void;
  onGuestMsg?: (from: string, msg: unknown) => void;
  onSignal?: (from: string, data: unknown) => void;
  onMembers?: () => void;
  onGuestLeft?: (userId: string) => void;
  onHostAway?: (away: boolean) => void;
  onClosed?: (reason: string) => void;
  left = false;
  constructor(private relay: Relay, public myId: string, host: boolean) {
    this.isHost = host;
    if (host) relay.hostId = myId;
  }
  get members(): RoomMember[] {
    return this.relay.members;
  }
  /** messages go over the wire as JSON */
  private wire(msg: unknown): unknown {
    return JSON.parse(JSON.stringify(msg));
  }
  sendAll(msg: unknown): void {
    const data = this.wire(msg);
    for (const l of this.relay.links.values()) if (l !== this) this.relay.post(this, () => l.onHostMsg?.(data));
  }
  sendHost(msg: unknown): void {
    const data = this.wire(msg);
    const host = this.relay.links.get(this.relay.hostId);
    this.relay.post(this, () => host?.onGuestMsg?.(this.myId, data));
  }
  sendTo(userId: string, data: unknown): void {
    const d = this.wire(data);
    const to = this.relay.links.get(userId);
    this.relay.post(this, () => to?.onSignal?.(this.myId, d));
  }
  leave(): void {
    this.left = true;
    this.relay.links.delete(this.myId);
  }
}

const still = (): Input => ({ mx: 0, my: 0, ax: 0, ay: -1, atk: false, sprint: false });

/** a host and one guest; `made`: the guest has already made their character (most tests skip the maker) */
function room(split: 0 | 1 = 0, made = true) {
  const relay = new Relay();
  const profile = newProfile();
  const run = startUniverse(profile, 'me', 1, 9001);
  run.split = split;
  const host = new Session(run, 'me');
  const hostLink = new FakeLink(relay, 'me', true);
  relay.join(hostLink);
  host.hostOn(hostLink as unknown as Link);
  const guestLink = new FakeLink(relay, 'g1', false);
  relay.join(guestLink);
  const guest = Session.guest(guestLink as unknown as Link, 'g1', 'Friend', PRESETS[3]!);
  /** play `secs` seconds at 60 frames a second on both machines */
  const play = (secs: number): void => {
    for (let i = 0; i < Math.round(secs * 60); i++) {
      relay.now += 1 / 60;
      relay.deliver();
      host.advance(1 / 60);
      guest.advance(1 / 60);
    }
  };
  if (made) {
    play(0.6);
    guest.intent({ t: 'look', code: lookCode(PRESETS[3]!), name: 'Friend' });
    play(0.3);
  }
  return { relay, host, guest, play };
}

describe('co-op over a laggy relay', () => {
  it('someone new to the world makes their character first, then steps in looking like it', () => {
    const { host, guest, play } = room(0, false);
    play(0.6);
    const g = host.run.players.g1!;
    expect(g.wait).toBe(1);
    expect(g.on).toBe(0);
    expect(guest.player?.wait).toBe(1);
    // walking before they are in does nothing
    const x = g.x;
    guest.input = { ...still(), mx: 1 };
    play(0.5);
    expect(host.run.players.g1!.x).toBe(x);
    guest.input = still();
    const look = { ...PRESETS[5]!, hair: 'afro', extra: 'cape' };
    guest.intent({ t: 'look', code: lookCode(look), name: 'Wren' });
    play(0.6);
    const h = host.run.players.g1!;
    expect(h.wait).toBeUndefined();
    expect(h.on).toBe(1);
    expect(h.name).toBe('Wren');
    expect(lookCode(h.look)).toBe(lookCode(look));
    // the host's picture of everyone carries the look back to the guest
    expect(lookCode(guest.run.players.g1!.look)).toBe(lookCode(look));
    expect(guest.run.players.g1!.on).toBe(1);
  });

  it('a friend on a copy of the game from before the maker steps straight in', () => {
    const { host, relay, play } = room();
    const old = new FakeLink(relay, 'g2', false);
    relay.join(old);
    old.sendHost({ t: 'hello', name: 'Oldie', look: 2 });
    play(0.6);
    const g = host.run.players.g2!;
    expect(g.wait).toBeUndefined();
    expect(g.on).toBe(1);
    expect(g.look).toEqual(PRESETS[2]);
  });

  it('a guest says hello and gets the whole world', () => {
    const { host, guest, play } = room(0, false);
    expect(guest.ready).toBe(false);
    play(0.6);
    expect(guest.ready).toBe(true);
    expect(host.run.players.g1).toBeDefined();
    expect(host.run.players.g1!.name).toBe('Friend');
    expect(guest.run.seed).toBe(host.run.seed);
    expect(guest.run.world.seed).toBe(host.run.world.seed);
    expect(guest.run.players.me).toBeDefined();
    expect(guest.run.players.g1).toBeDefined();
    expect(guest.run.universe).toBe(host.run.universe);
  });

  it('the guest\'s movement and strikes reach the host', () => {
    const { host, guest, play } = room();
    play(0.6);
    // walk up to the stone
    guest.input = { ...still(), my: -1 };
    play(0.75);
    guest.input = still();
    play(0.6);
    const gp = guest.run.players.g1!;
    const hp = host.run.players.g1!;
    expect(Math.hypot(gp.x - C, gp.y - C)).toBeLessThan(3.2);
    expect(Math.hypot(hp.x - gp.x, hp.y - gp.y)).toBeLessThan(0.05);
    const souls = host.run.souls;
    for (let i = 0; i < 5; i++) {
      guest.intent({ t: 'strike' });
      play(0.1);
    }
    play(0.4);
    expect(hp.stats.strikes).toBe(5);
    expect(host.run.souls).toBeGreaterThan(souls);
    // and the guest sees the souls the host now has
    play(0.4);
    expect(guest.run.souls).toBeCloseTo(host.run.souls, -1);
    expect(guest.run.earned).toBeGreaterThan(0);
  });

  it('in an own-camps world the guest strikes their own stone and sees their own camp\'s souls', () => {
    const { host, guest, play } = room(1);
    play(0.6);
    const camp = host.run.camps?.g1;
    expect(camp).toBeDefined();
    const gp = guest.run.players.g1!;
    // the guest wakes beside their own stone
    expect(Math.hypot(gp.x - camp!.x, gp.y - camp!.y)).toBeLessThan(6);
    guest.input = { ...still(), mx: (camp!.x + 0.5 - gp.x) / 4, my: (camp!.y + 2 - gp.y) / 4 };
    for (let i = 0; i < 120 && Math.hypot(gp.x - camp!.x - 0.5, gp.y - camp!.y - 2) > 0.4; i++) play(1 / 60);
    guest.input = still();
    play(0.6);
    for (let i = 0; i < 5; i++) {
      guest.intent({ t: 'strike' });
      play(0.1);
    }
    play(0.5);
    expect(host.run.players.g1!.stats.strikes).toBe(5);
    expect(camp!.souls).toBeGreaterThan(0);
    expect(host.run.souls).toBe(0);
    // the 12-a-second picture carries the guest's purse (the whole copy only comes once a second)
    camp!.souls = 4242;
    play(0.3);
    expect(guest.run.camps!.g1!.souls).toBeCloseTo(4242, 0);
    expect(guest.run.souls).toBe(host.run.souls);
  });

  it('a guest builds, the host places it, and the new piece comes back to the guest', () => {
    const { host, guest, play } = room();
    play(0.6);
    host.run.players.g1!.mats = { wood0: 50, stone: 50 };
    const gp = guest.run.players.g1!;
    const x = Math.floor(gp.x) + 2;
    const y = Math.floor(gp.y) + 1;
    guest.intent({ t: 'build', id: 'campfire', x, y });
    play(1.2);
    expect(host.run.world.pieces[key(x, y)]?.id).toBe('campfire');
    expect(guest.run.world.pieces[key(x, y)]?.id).toBe('campfire');
    // it was paid from the guest's own backpack, and the guest sees that
    expect(host.run.players.g1!.mats.wood0).toBeLessThan(50);
    expect(guest.run.players.g1!.mats.wood0).toBe(host.run.players.g1!.mats.wood0);
  });

  it('enemies the host spawns show up on the guest, where the host has them', () => {
    const { host, guest, play } = room();
    play(0.6);
    const e = spawnEnemy(host.run, 'slime', C + 30, C + 30, 0)!;
    play(0.5);
    const seen = guest.run.enemies.find((x) => x.id === e.id);
    expect(seen).toBeDefined();
    expect(seen!.k).toBe('slime');
    const he = host.run.enemies.find((x) => x.id === e.id)!;
    expect(Math.hypot(seen!.x - he.x, seen!.y - he.y)).toBeLessThan(1.5);
  });

  it('positions converge both ways once everyone stops', () => {
    const { host, guest, play, relay } = room();
    play(0.6);
    host.input = { ...still(), mx: 1, my: 0.4 };
    guest.input = { ...still(), mx: -1, my: 0.6 };
    play(1.5);
    host.input = still();
    guest.input = still();
    play(1.0);
    const hostMe = host.run.players.me!;
    const guestSeesHost = guest.run.players.me!;
    const guestMe = guest.run.players.g1!;
    const hostSeesGuest = host.run.players.g1!;
    expect(Math.hypot(hostMe.x - guestSeesHost.x, hostMe.y - guestSeesHost.y)).toBeLessThan(0.05);
    expect(Math.hypot(guestMe.x - hostSeesGuest.x, guestMe.y - hostSeesGuest.y)).toBeLessThan(0.05);
    // and they did move
    expect(Math.hypot(hostMe.x - (C + 0.5), hostMe.y - (C + 4.5))).toBeGreaterThan(3);
    expect(relay.sent).toBeGreaterThan(50);
  });

  it('while moving, the guest\'s view of the host trails by no more than the lag', () => {
    const { host, guest, play } = room();
    play(0.6);
    host.input = { ...still(), mx: 1 };
    let worst = 0;
    for (let i = 0; i < 90; i++) {
      play(1 / 60);
      if (i > 30) worst = Math.max(worst, Math.abs(host.run.players.me!.x - guest.run.players.me!.x));
    }
    // speed 5.4 tiles a second, up to 0.2 s of lag plus a 12 Hz picture and smoothing
    expect(worst).toBeLessThan(2.5);
    expect(worst).toBeGreaterThan(0);
  });

  it('a guest that leaves is marked away on the host and keeps its character', () => {
    const { host, guest, play, relay } = room();
    play(0.6);
    guest.leave();
    relay.links.get('me')!.onMembers?.();
    play(0.2);
    expect(host.run.players.g1!.on).toBe(0);
  });
});

describe('co-op edge cases', () => {
  it('friends who come along into the next universe keep getting the host\'s picture', () => {
    const { relay, guest, play } = room();
    play(3);
    expect(guest.ready).toBe(true);
    // the host flees and starts the next universe with the same room (App.begin with carryGuests)
    const next = startUniverse(newProfile(), 'me', 2, 4242);
    addPlayer(next, 'g1', 'Friend', 3);
    const host2 = new Session(next, 'me');
    host2.hostOn(relay.links.get('me') as unknown as Link);
    const play2 = (secs: number): void => {
      for (let i = 0; i < Math.round(secs * 60); i++) {
        relay.now += 1 / 60;
        relay.deliver();
        host2.advance(1 / 60);
        guest.advance(1 / 60);
      }
    };
    play2(1);
    expect(guest.run.seed).toBe(next.seed);
    const e = spawnEnemy(host2.run, 'slime', C + 20, C + 20, 0)!;
    host2.run.souls = 777;
    play2(0.6);
    expect(guest.run.enemies.some((x) => x.id === e.id && x.k === 'slime')).toBe(true);
    expect(guest.run.souls).toBe(777);
  });

  it('a guest knocking on a full world is told so instead of watching it without a body', () => {
    const { host, guest, play } = room(0, false);
    for (const id of ['a', 'b', 'c']) addPlayer(host.run, id, id, 0);
    play(1);
    expect(guest.closed).not.toBe('');
  });

  it('a malformed message from a guest cannot stop the host\'s world', () => {
    const { host, play, relay } = room();
    play(0.6);
    const gl = relay.links.get('g1')!;
    gl.sendHost({ t: 'it', it: { t: 'poi', key: 5 } });
    gl.sendHost({ t: 'in', i: [1, 0] });
    const t0 = host.run.t;
    expect(() => play(0.5)).not.toThrow();
    expect(host.run.t).toBeGreaterThan(t0 + 0.3);
    expect(Number.isFinite(host.run.players.g1!.x)).toBe(true);
  });

  it('nothing a guest presses before the world arrives is sent', () => {
    const { host, guest, play } = room(0, false);
    host.run.souls = 1000;
    guest.intent({ t: 'gen', id: 'sprite', n: 1 });
    play(0.6);
    expect(host.run.gens.sprite ?? 0).toBe(0);
  });
});

describe('story scenes in co-op', () => {
  it('the world waits until every player has finished their scene', () => {
    const { host, guest, play } = room();
    play(0.6);
    // the guest is watching a scene: the host's world stands still and everyone is told who they wait for
    guest.setScene(true);
    play(0.4);
    const t0 = host.run.t;
    play(1);
    expect(host.run.t).toBe(t0);
    expect(host.waiting()).toEqual(['Friend']);
    expect(guest.waiting()).toEqual(['Friend']);
    // the host watches one too; the guest finishing theirs is not enough
    host.setScene(true);
    guest.setScene(false);
    play(0.5);
    expect(host.run.t).toBe(t0);
    expect(guest.waiting().length).toBe(1);
    // everyone done: the world moves again
    host.setScene(false);
    play(0.5);
    expect(host.run.t).toBeGreaterThan(t0);
    expect(guest.waiting()).toEqual([]);
  });

  it('a guest who leaves mid-scene stops holding the world up', () => {
    const { relay, host, guest, play } = room();
    play(0.6);
    guest.setScene(true);
    play(0.5);
    const t0 = host.run.t;
    play(0.5);
    expect(host.run.t).toBe(t0);
    // the guest's game is gone (closed tab, lost connection): only the host carries on
    guest.leave();
    for (let i = 0; i < 60 * 3.5; i++) {
      relay.now += 1 / 60;
      relay.deliver();
      host.advance(1 / 60);
    }
    expect(host.run.t).toBeGreaterThan(t0);
  });
});
