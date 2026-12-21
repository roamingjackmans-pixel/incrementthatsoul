// The screen furniture: the always-on HUD, and one menu window at a time over the world.
import type { App } from '../app';
import { B } from '../data/balance';
import { BIOMES } from '../data/biomes';
import type { AchDef } from '../data/achievements';
import { DIFFS, PACTS, UPGRADES } from '../data/economy';
import { ENEMY } from '../data/enemies';
import { BASE, WEAPONS } from '../data/items';
import { MAT } from '../data/biomes';
import { UNIVERSE_NAMES } from '../data/story';
import { econOf, heldOf, kingMortal, mayUse, stoneOf } from '../core/camp';
import { pactReady, sps, stonePct, strikePower, upCost, upgradeUnlocked } from '../core/economy';
import { itemName, playerStats } from '../core/mods';
import { heldWeapon, packCap, packUsed } from '../core/pack';
import { enemyLevel, playerLevel } from '../core/level';
import { QUALITY } from '../data/items';
import { interactTarget, type Target } from '../core/sim';
import type { Run } from '../core/types';
import { C, biomeAt, clock, key } from '../core/world';
import type { Press } from '../game/input';
import { iconUrl } from '../render/actors';
import { fmt } from '../render/text';
import { bar, clear, focusFirst, h, hideTip, img, navigate, pressFocused, resetLive, runLive, setLive } from './dom';
import { drawMini } from './map';
import { revealFog } from './fog';
import { PANELS, buildBar, chestInReach, stationAt } from './panels';
import { MENUS } from './menus';

export type PanelName = keyof typeof PANELS | keyof typeof MENUS;

export function win(ui: UI, title: string, cls: string, body: (Node | null | false)[], opts: { noClose?: boolean; head?: Node[] } = {}): HTMLElement {
  return h('div', { class: `win panel ${cls}`, role: 'dialog', 'aria-label': title },
    h('header', null, h('h2', { text: title }), ...(opts.head ?? []), opts.noClose ? null : h('button', { class: 'x small', text: '✕', 'aria-label': 'Close', click: () => ui.back() })),
    h('div', { class: 'body' }, ...body.filter((x): x is Node => !!x)));
}

export class UI {
  root: HTMLElement;
  private hud: HTMLElement;
  private scrim: HTMLElement;
  private bbar: HTMLElement | null = null;
  panel: PanelName | '' = '';
  arg: unknown = null;
  /** what each menu remembers between openings (tabs, filters) */
  state: Record<string, unknown> = {};
  private lives: (() => void)[] = [];
  private hudLives: (() => void)[] = [];
  private barLives: (() => void)[] = [];
  /** the world and player the open window was built from (a guest's are replaced with every copy from the host) */
  private built: [unknown, unknown] = [null, null];
  /** counts every time a window is opened (not when the open one is rebuilt) */
  opens = 0;
  private acc = 0;
  private mapAcc = 0;
  private toasts: HTMLElement;
  /** what you just picked up (top-left), one row per material that adds up while it keeps coming */
  private gains: HTMLElement;
  private gainRows = new Map<string, { el: HTMLElement; num: HTMLElement; n: number; timer: number }>();
  private achs: HTMLElement;
  private mini!: HTMLCanvasElement;
  target: Target | null = null;
  private sig = '';

  constructor(private app: App, parent: HTMLElement) {
    this.root = parent.appendChild(h('div', { id: 'ui' }));
    this.hud = this.root.appendChild(h('div', { id: 'hud' }));
    this.toasts = h('div', { id: 'h-toasts' });
    this.achs = h('div', { id: 'h-ach' });
    this.gains = h('div', { id: 'h-gains', 'aria-live': 'polite' });
    this.scrim = this.root.appendChild(h('div', { id: 'scrim', style: 'display:none' }));
    this.scrim.addEventListener('mousedown', (e) => {
      if (e.target === this.scrim && this.panel && !MENUS_MODAL.has(this.panel)) this.back();
    });
    this.buildHud();
  }

  // ---------------------------------------------------------------- windows

  open(name: PanelName, arg: unknown = null): void {
    // the in-world windows need a world and a body in it (not yet, for a guest still waiting for the host)
    if (name in PANELS && name !== 'feats' && !(this.app.run && this.app.me)) return;
    hideTip();
    this.panel = name;
    this.arg = arg;
    this.opens++;
    this.render();
    this.app.controls.uiOpen = true;
    this.app.onPanel();
    focusFirst(this.scrim);
  }

  /** leave a window: back to the world, or to the title when there is no world */
  back(): void {
    if (this.app.session) this.close();
    else this.open('title');
  }

  toggle(name: PanelName): void {
    if (this.panel === name) this.close();
    else this.open(name);
  }

  close(): void {
    if (!this.panel) return;
    hideTip();
    this.panel = '';
    this.lives = [];
    clear(this.scrim);
    this.scrim.style.display = 'none';
    this.app.controls.uiOpen = false;
    this.app.onPanel();
    (document.activeElement as HTMLElement | null)?.blur();
  }

  /** build the open window again (after something in it changed), keeping the scroll and the focused button */
  refresh(): void {
    if (!this.panel) return;
    const body = this.scrim.querySelector('.body');
    const top = body?.scrollTop ?? 0;
    const foc = document.activeElement as HTMLElement | null;
    const fk = foc?.dataset.k;
    const fi = foc && this.scrim.contains(foc) ? [...this.scrim.querySelectorAll('button,input,select')].indexOf(foc) : -1;
    this.render();
    const nb = this.scrim.querySelector('.body');
    if (nb) nb.scrollTop = top;
    const again = fk ? this.scrim.querySelector<HTMLElement>(`[data-k="${fk}"]`) : null;
    const byIndex = fi >= 0 ? (this.scrim.querySelectorAll<HTMLElement>('button,input,select')[fi] ?? null) : null;
    const el = again ?? byIndex;
    if (el && !(el as HTMLButtonElement).disabled) el.focus({ preventScroll: true });
    else if (fi >= 0) focusFirst(this.scrim);
  }

  private render(): void {
    const name = this.panel;
    if (!name) return;
    const make = (PANELS as Record<string, PanelFn>)[name] ?? (MENUS as Record<string, PanelFn>)[name];
    const keep = resetLive();
    clear(this.scrim);
    this.scrim.className = MENUS_SOLID.has(name) ? 'solid' : '';
    this.scrim.style.display = 'flex';
    this.scrim.appendChild(make!(this, this.app, this.arg));
    this.lives = resetLive();
    setLive(keep);
    this.sig = this.signature();
    this.built = [this.app.run, this.app.me];
  }

  /** when this changes, the open window is rebuilt (something was bought, crafted, placed...) */
  private signature(): string {
    const run = this.app.run;
    const p = this.app.me;
    if (!run || !p) return '';
    switch (this.panel) {
      case 'shop': {
        const ec = econOf(run, p.id);
        return `${ec.ups.length}|${ec.pacts.length}|${pactReady(run, p.id)}|${UPGRADES.reduce((a, u) => a + (upgradeUnlocked(run, u, p.id) ? 1 : 0), 0)}|${Object.keys(ec.gens).length}`;
      }
      case 'gear': return `${p.bag.length}|${p.bag.map((i) => i.uid + (i.k ?? 0) + i.l * 7 + i.q).join()}|${Object.values(p.eq).map((i) => (i ? i.uid + i.l : 0)).join()}|${p.food.length}|${p.hand}|${(p.bar ?? []).map((x) => (!x ? 0 : x.k === 'tool' ? x.tool : x.it.uid + x.it.l)).join()}|${Object.keys(p.mats ?? {}).length}|${p.packUp ?? 0}`;
      case 'craft': {
        const ec = econOf(run, p.id);
        // a new material held can make a new recipe show
        // ...and walking to another station shows that station's list
        return `${this.app.lastItem?.uid}|${ec.axe}|${ec.pick}|${Object.keys(run.bosses).length}|${run.world.rev}|${Object.keys(heldOf(ec)).length}|${stationAt(run, p, (this.arg as { at?: [number, number] } | null)?.at)}`;
      }
      case 'feats': return String(Object.keys(this.app.profile.ach).length);
      case 'chest': {
        const at = (this.arg as { at?: [number, number] } | null)?.at;
        const st = at ? run.world.store?.[key(at[0], at[1])] : undefined;
        return `${JSON.stringify(st ?? null)}|${JSON.stringify(p.mats ?? {})}|${p.bag.map((i) => i.uid).join()}`;
      }
      default: return '';
    }
  }

  // ---------------------------------------------------------------- controller / keys in menus

  /** returns true when the press was used by a menu */
  press(p: Press): boolean {
    if (!this.panel) return false;
    const dir = p === 'ui:up' ? 'up' : p === 'ui:down' ? 'down' : p === 'ui:left' ? 'left' : p === 'ui:right' ? 'right' : null;
    if (dir) navigate(this.scrim, dir);
    else if (p === 'ui:ok') pressFocused();
    else if (p === 'ui:tabL' || p === 'ui:tabR') {
      const tabs = [...this.scrim.querySelectorAll<HTMLButtonElement>('.tabs button')];
      const i = tabs.findIndex((t) => t.classList.contains('on'));
      const n = tabs[(i + (p === 'ui:tabR' ? 1 : tabs.length - 1)) % Math.max(1, tabs.length)];
      n?.click();
    } else if (p === 'back' || p === 'menu') {
      if (!MENUS_MODAL.has(this.panel)) this.back();
      else this.scrim.querySelector<HTMLElement>('[data-back]')?.click();
    } else if (p === this.panel) this.back();
    else if ((p === 'zoomIn' || p === 'zoomOut') && this.panel === 'map') (this.state.mapZoom as ((f: number) => void) | undefined)?.(p === 'zoomIn' ? 1 / 1.6 : 1.6);
    else if (p === 'shop' || p === 'craft' || p === 'gear' || p === 'map' || p === 'feats') {
      if (!MENUS_MODAL.has(this.panel) && this.app.run) this.open(p);
    }
    return true;
  }

  // ---------------------------------------------------------------- pop-ups

  toast(msg: string, big = false): void {
    while (this.toasts.children.length >= 4) this.toasts.firstChild!.remove();
    const el = this.toasts.appendChild(h('div', { class: big ? 'toast big' : 'toast', text: msg, role: 'status' }));
    setTimeout(() => el.remove(), big ? 5200 : 3600);
  }

  /** a pickup: +n of a material in the corner feed */
  gained(m: string, n: number): void {
    if (!(n > 0)) return;
    let row = this.gainRows.get(m);
    if (!row) {
      while (this.gains.children.length >= 6) {
        const old = this.gains.firstElementChild!;
        for (const [k, r] of this.gainRows) if (r.el === old) {
          clearTimeout(r.timer);
          this.gainRows.delete(k);
        }
        old.remove();
      }
      const num = h('b');
      const el = h('div', { class: 'gain' }, img(iconUrl(m), 16), num, h('span', { text: m === 'souls' ? 'Souls' : (MAT[m]?.name ?? m) }));
      row = { el, num, n: 0, timer: 0 };
      this.gainRows.set(m, row);
    }
    const r = row;
    r.el.classList.remove('out', 'pop');
    this.gains.appendChild(r.el); // the newest at the bottom
    void r.el.offsetWidth;
    r.el.classList.add('pop');
    r.n += n;
    r.num.textContent = `+${fmt(r.n)}`;
    clearTimeout(r.timer);
    r.timer = setTimeout(() => {
      r.el.classList.add('out');
      r.timer = setTimeout(() => {
        r.el.remove();
        this.gainRows.delete(m);
      }, 450) as unknown as number;
    }, 3500) as unknown as number;
  }

  achievement(a: AchDef): void {
    while (this.achs.children.length >= 3) this.achs.firstChild!.remove();
    const el = this.achs.appendChild(h('div', { class: 'achpop' }, h('b', { text: `★ ${a.name}` }), h('span', { text: a.desc })));
    setTimeout(() => el.remove(), 5200);
  }

  // ---------------------------------------------------------------- the HUD

  private buildHud(): void {
    const app = this.app;
    const run = (): Run | null => app.run;
    const L = (fn: () => void): void => {
      this.hudLives.push(fn);
    };
    const T = (el: HTMLElement, fn: () => string): HTMLElement => {
      let last = '';
      L(() => {
        const s = fn();
        if (s !== last) {
          last = s;
          el.textContent = s;
        }
      });
      return el;
    };
    // souls
    this.hud.appendChild(h('div', { id: 'h-souls', class: 'box' },
      h('div', { class: 'row' }, img(iconUrl('souls'), 28), T(h('span', { class: 'n' }), () => {
        const r = run();
        return fmt(r ? econOf(r, app.me?.id).souls : 0);
      })),
      T(h('div', { class: 's' }), () => {
        const r = run();
        const p = app.me;
        return r && p ? `+${fmt(sps(r, p.id))} a second · ${fmt(strikePower(r, p))} a strike` : '';
      })));
    // health and stamina
    const [hp, setHp] = bar('hp');
    const [st, setSt] = bar('st');
    const hpT = h('span');
    const lvT = h('b', { class: 'lv', title: 'Your level: the average of what is in your hand and your helm, chest and legs. Five levels under an enemy you barely hurt it.' });
    this.hud.appendChild(h('div', { id: 'h-vitals', class: 'box' }, h('div', { class: 'lab' }, h('span', null, lvT, ' Health'), hpT), hp, st));
    L(() => {
      const r = run();
      const p = app.me;
      if (!r || !p) return;
      const s = playerStats(r, p);
      setHp(p.hp / s.maxHp);
      setSt(p.st / s.maxSt);
      const t = `${fmt(Math.max(0, Math.ceil(p.hp)))} / ${fmt(Math.round(s.maxHp))}`;
      if (hpT.textContent !== t) hpT.textContent = t;
      const lt = `Lv ${playerLevel(r, p)}`;
      if (lvT.textContent !== lt) lvT.textContent = lt;
    });
    const buffs = this.hud.appendChild(h('div', { id: 'h-buffs' }));
    let buffSig = '';
    L(() => {
      const p = app.me;
      const s = p ? p.food.map((f) => `${f[0]}:${Math.ceil(f[1] / 10)}`).join() : '';
      if (s === buffSig) return;
      buffSig = s;
      clear(buffs);
      for (const f of p?.food ?? []) buffs.appendChild(h('span', null, img(iconUrl(f[0]), 16), ` ${MAT[f[0]]?.name ?? f[0]} ${Math.ceil(f[1] / 60)}m`));
    });
    // the hunt
    const [hunt, setHunt] = bar('hunt');
    this.hud.appendChild(h('div', { id: 'h-top', class: 'box' },
      h('div', { class: 't' },
        T(h('span'), () => {
          const r = run();
          return r ? `${UNIVERSE_NAMES[Math.min(UNIVERSE_NAMES.length - 1, r.universe - 1)] ?? 'Universe ' + r.universe} · ${DIFFS[r.diff]?.name ?? ''}` : '';
        }),
        T(h('span'), () => {
          const r = run();
          if (!r) return '';
          const c = clock(r.t, r.dayOff);
          const day = Math.floor((r.t + r.dayOff) / B.day.len) + 1;
          return `Day ${day} · ${c < 0.08 ? 'Dawn' : c < 0.5 ? 'Day' : c < B.day.nightFrom ? 'Dusk' : c < B.day.nightTo ? 'Night' : 'Dawn'}`;
        })),
      hunt,
      T(h('div', { class: 't', style: 'justify-content:center;margin-top:3px' }), () => {
        const r = run();
        if (!r) return '';
        if (r.won) return 'Mister Hush is gone.';
        if (r.ritual > 0) return `Hold the stone! The banishing ends in ${Math.ceil(r.ritual)} s`;
        if (r.king === 1) return r.clean ? 'HE IS HERE, AND HE CAN BLEED.' : 'HE IS HERE. HE CANNOT BE HURT. RUN.';
        return `Mister Hush is ${(r.hunt * 100).toFixed(1)}% of the way to finding you`;
      })));
    L(() => setHunt(run()?.won ? 0 : (run()?.hunt ?? 0)));
    // the Soulstone, when you stand by it
    const [stone, setStone] = bar('stone');
    const stoneBox = this.hud.appendChild(h('div', { id: 'h-stone', class: 'box' },
      T(h('div'), () => {
        const r = run();
        if (!r) return '';
        const ec = econOf(r, app.me?.id);
        const own = r.split === 1 ? 'Your ' : 'The ';
        return ec.clean ? `${own}Clean Stone: every soul is free. It gives without end.` : `${own}Cursed Soulstone: ${(stonePct(r, app.me?.id) * 100).toFixed(2)}% broken`;
      }), stone));
    L(() => {
      const r = run();
      const p = app.me;
      const at = r && p ? stoneOf(r, p.id) : null;
      const near = !!at && !!p && Math.hypot(p.x - at.x, p.y - at.y) < 9 && !this.panel;
      stoneBox.style.display = near ? '' : 'none';
      if (r && near) setStone(stonePct(r, p!.id));
    });
    // co-op: the world waits while someone finishes a story scene
    const waitBox = this.hud.appendChild(h('div', { id: 'h-wait', class: 'box', style: 'display:none', role: 'status' }));
    L(() => {
      const s = app.session;
      const names = s && s.mode !== 'solo' && !app.cut.playing ? s.waiting() : [];
      const t = names.length ? `Waiting for ${names.join(' and ')} to finish the story scene…` : '';
      if (waitBox.textContent !== t) waitBox.textContent = t;
      waitBox.style.display = t ? '' : 'none';
    });
    // right: minimap and menu buttons
    this.mini = h('canvas', { id: 'h-map', width: 132, height: 132, title: 'Map', click: () => this.toggle('map') });
    const btn = (name: PanelName, label: string, press: Press): HTMLButtonElement => {
      const k = h('span', { class: 'k' });
      const b = h('button', { click: () => this.toggle(name), 'aria-label': label }, label, k);
      L(() => {
        const s = app.controls.label(press);
        if (k.textContent !== s) k.textContent = s;
      });
      return b;
    };
    const shopB = btn('shop', 'Soulstone', 'shop');
    const gearB = btn('gear', 'Gear', 'gear');
    const buildB = h('button', { click: () => app.toggleBuild(), 'aria-label': 'Build' }, 'Build', h('span', { class: 'k', text: 'B' }));
    this.hud.appendChild(h('div', { id: 'h-right' }, this.mini,
      h('div', { id: 'h-btns' }, shopB, btn('craft', 'Craft', 'craft'), buildB, gearB, btn('feats', 'Feats', 'feats'), btn('menu', 'Menu', 'menu'))));
    L(() => {
      const r = run();
      const me = app.me;
      if (!r || !me) return;
      const ec = econOf(r, me.id);
      let can = pactReady(r, me.id) >= 0;
      if (!can) for (const u of UPGRADES) if (!ec.ups.includes(u.id) && upgradeUnlocked(r, u, me.id) && upCost(r, u, me.id) <= ec.souls) {
        can = true;
        break;
      }
      shopB.classList.toggle('ping', can);
      gearB.classList.toggle('ping', app.newItems > 0);
      const full = Array.isArray(me.bar) && packUsed(r, me) >= packCap(r, me);
      gearB.classList.toggle('full', full);
      gearB.title = full ? 'Your backpack is full' : '';
    });
    // bottom: skill, potion, roll
    const [cdS, setCdS] = bar('cd');
    const [cdP, setCdP] = bar('cd');
    const skIcon = img(iconUrl('souls'), 32);
    const skName = h('div');
    const potN = h('div');
    const potIcon = img(iconUrl('potion0'), 32);
    // the hand bar: 8 slots on keys 1-8; only what is in your hand counts
    const handBox = h('div', { id: 'h-hand' });
    const handBtns = Array.from({ length: 8 }, (_, i) => {
      const im = h('img', { width: 32, height: 32, alt: '', style: 'image-rendering:pixelated' });
      const b = h('button', { class: 'hs empty', 'data-k': `hand-${i + 1}`, 'aria-label': `Hand slot ${i + 1}`, click: () => app.intent({ t: 'hand', i }) }, im, h('span', { class: 'n', text: String(i + 1) }));
      handBox.appendChild(b);
      return [b, im] as const;
    });
    let handSig = '';
    L(() => {
      const r = run();
      const p = app.me;
      if (!r || !p || !Array.isArray(p.bar)) return;
      const ec = econOf(r, p.id);
      const sig = `${p.hand}|${p.bar.map((x) => (!x ? '' : x.k === 'tool' ? x.tool + ec[x.tool] : `${x.it.b}:${x.it.uid}:${x.it.l}`)).join(',')}`;
      if (sig === handSig) return;
      handSig = sig;
      handBtns.forEach(([b, im], i) => {
        const x = p.bar[i] ?? null;
        b.classList.toggle('on', i === p.hand);
        b.classList.toggle('empty', !x);
        const name = !x ? 'empty (bare hands)' : x.k === 'tool' ? (x.tool === 'axe' ? `Axe, tier ${ec.axe}` : `Pickaxe, tier ${ec.pick}`) : itemName(x.it);
        b.title = `${i + 1}: ${name}`;
        b.setAttribute('aria-label', `Hand slot ${i + 1}: ${name}`);
        b.style.borderColor = x?.k === 'item' && i !== p.hand ? QUALITY[x.it.q]!.c : '';
        if (x) im.src = x.k === 'tool' ? iconUrl(`${x.tool}_${Math.max(1, ec[x.tool])}`) : iconUrl(x.it.b);
      });
    });
    this.hud.appendChild(h('div', { id: 'h-bottom' }, handBox,
      h('div', { class: 'slot box' }, skIcon, skName, cdS, T(h('div', { class: 'dim' }), () => app.controls.label('skill') || 'F')),
      h('div', { class: 'slot box' }, potIcon, potN, cdP, T(h('div', { class: 'dim' }), () => app.controls.label('potion'))),
      h('div', { class: 'slot box' }, h('div', { style: 'font-size:1.4rem;line-height:32px', text: '↯' }), h('div', { text: 'Roll' }), h('div', { style: 'height:5px' }), T(h('div', { class: 'dim' }), () => app.controls.label('dodge')))));
    let skSig = '';
    L(() => {
      const r = run();
      const p = app.me;
      if (!r || !p) return;
      const s = playerStats(r, p);
      setCdS(1 - p.scd / Math.max(0.1, s.weapon.skill.cd));
      setCdP(1 - p.pcd / B.player.potionCd);
      const wpn = heldWeapon(p);
      const wid = wpn?.b ?? 'fist';
      // potions come out of your backpack
      const bag = p.mats ?? {};
      let pt = -1;
      let pn = 0;
      for (let t = 5; t >= 0; t--) if ((bag[`potion${t}`] ?? 0) > 0) {
        if (pt < 0) pt = t;
        pn += bag[`potion${t}`]!;
      }
      const sig = `${wid}|${pt}|${pn}`;
      if (sig === skSig) return;
      skSig = sig;
      skIcon.src = wpn ? iconUrl(wid) : iconUrl('souls');
      skName.textContent = WEAPONS[s.weapon.kind].skill.name;
      potIcon.src = iconUrl(`potion${Math.max(0, pt)}`);
      potIcon.style.opacity = pn ? '1' : '0.35';
      potN.textContent = pn ? `Potion ×${pn}` : 'No potions';
    });
    // interact prompt
    const prompt = this.hud.appendChild(h('div', { id: 'h-prompt', class: 'box', style: 'display:none' }));
    let prSig = '';
    L(() => {
      const r = run();
      const p = app.me;
      this.target = r && p && p.dead <= 0 && !this.panel && !app.build ? interactTarget(r, p) : null;
      const at = r && p ? stoneOf(r, p.id) : { x: C, y: C };
      const near = !!r && !!p && !this.panel && !app.build && Math.hypot(p.x - at.x, p.y - at.y) <= B.stone.range && p.dead <= 0;
      const rite = !!r && !this.target && r.king === 1 && kingMortal(r) && !r.ritual && !r.won && Object.keys(r.shrines).length >= 6 && !!p && Math.hypot(p.x - at.x, p.y - at.y) < 6;
      const s = this.target ? `${app.controls.label('interact')}|${this.target.label}` : rite ? `${app.controls.label('interact')}|Begin the banishing` : near ? `${app.controls.device === 'pad' ? 'RT' : 'Click'}|Strike the Soulstone` : '';
      if (s === prSig) return;
      prSig = s;
      clear(prompt);
      prompt.style.display = s ? '' : 'none';
      if (s) {
        const [k, label] = s.split('|');
        prompt.append(h('kbd', { text: k! }), label!);
      }
    });
    // boss bar
    const [boss, setBoss] = bar('boss');
    const bossName = h('span');
    const bossLv = h('b');
    const bossBox = this.hud.appendChild(h('div', { id: 'h-boss', class: 'box' }, h('div', null, bossName, ' ', bossLv), boss));
    L(() => {
      const r = run();
      const p = app.me;
      let best = null;
      if (r && p) for (const e of r.enemies) if (e.boss && e.s !== 0 && e.hp > 0 && Math.hypot(e.x - p.x, e.y - p.y) < 34) best = e;
      bossBox.style.display = best ? '' : 'none';
      // the boss bar takes the Soulstone box's place while a fight is on
      this.hud.classList.toggle('bossing', !!best);
      if (best) {
        setBoss(best.hp / best.mhp);
        const n = ENEMY[best.k]?.name ?? '';
        if (bossName.textContent !== n) bossName.textContent = n;
        const lv = enemyLevel(r!, best);
        const gap = lv - playerLevel(r!, p!);
        const lt = `Level ${lv}`;
        if (bossLv.textContent !== lt) bossLv.textContent = lt;
        bossLv.className = gap >= B.level.red ? 'bad' : gap >= B.level.yellow ? 'warnc' : 'dim';
      }
    });
    // party
    const party = this.hud.appendChild(h('div', { id: 'h-party' }));
    let partySig = '';
    L(() => {
      const r = run();
      if (!r) return;
      const others = Object.values(r.players).filter((q) => q.on && q.id !== app.meId);
      const sig = others.map((q) => `${q.id}:${Math.round(q.hp)}:${q.dead > 0 ? 1 : 0}`).join();
      if (sig === partySig) return;
      partySig = sig;
      clear(party);
      for (const q of others) {
        const [b, set] = bar('hp');
        set(q.hp / playerStats(r, q).maxHp);
        party.appendChild(h('div', { class: 'box row' }, h('span', { text: q.dead > 0 ? `${q.name} (down)` : q.name }), b));
      }
    });
    // hints for new players
    // hidden until there is a hint to show (an empty box is a stray oval on screen)
    const hint = this.hud.appendChild(h('div', { id: 'h-hint', class: 'box', style: 'display:none' }));
    let hintSig = '';
    L(() => {
      const s = !this.panel && !app.build && app.profile.settings.hints ? this.hintText() : '';
      if (s === hintSig) return;
      hintSig = s;
      hint.textContent = s;
      hint.style.display = s ? '' : 'none';
    });
    const net = this.hud.appendChild(h('div', { id: 'h-net', class: 'box' }));
    L(() => {
      const s = app.session;
      const t = !s ? '' : s.closed ? s.closed : !s.ready ? 'Stepping into your friend’s world…' : s.crossing ? 'Your host is crossing into a new universe. You will follow…' : s.hostAway ? 'The host’s connection dropped. Waiting for them to come back…' : app.me && app.me.dead > 0 ? `You fell. Waking in ${Math.ceil(app.me.dead)}…` : '';
      if (net.textContent !== t) net.textContent = t;
      net.style.display = t ? '' : 'none';
    });
    this.hud.append(this.toasts, this.achs, this.gains);
  }

  private hintText(): string {
    const run = this.app.run;
    const p = this.app.me;
    const c = this.app.controls;
    if (!run || !p || run.universe > 1 || this.app.profile.universes > 0) return '';
    const pad = c.device === 'pad';
    const has = (id: string): boolean => Object.values(run.world.pieces).some((x) => x.id === id && mayUse(run, p.id, x));
    const ec = econOf(run, p.id);
    if (ec.earned < 15) return pad ? 'Walk up to the Cursed Soulstone with the left stick and press RT to strike it. Every strike frees souls.' : 'Walk up to the Cursed Soulstone (W A S D) and click it. Every strike frees souls.';
    if (!(ec.gens.sprite ?? 0) && ec.earned < 400) return `Open the Soulstone shop (${c.label('shop')}) and buy a Chisel Sprite: it keeps breaking the stone for you.`;
    if (((p.mats ?? {}).wood0 ?? 0) + ((p.mats ?? {}).stone ?? 0) < 4 && !has('bench')) return 'Punch trees and rocks to gather wood and stone. Bushes give berries.';
    if (!has('bench')) return `Press ${c.label('build')} to build. Put a Workbench near the Soulstone.`;
    const onBar = (p.bar ?? []).some((x) => x?.k === 'item');
    if (!onBar && !p.bag.length) return `Stand by the Workbench and press ${c.label('craft')} to craft your first weapon. Every piece rolls its own stats.`;
    if (!onBar) return `Press ${c.label('gear')} and put what you made in your hand.`;
    if (!heldWeapon(p) && run.t < 1800) return pad ? 'Press D-pad ← or → to take a weapon or tool in hand. Only what you hold counts.' : 'Press 1 to 8 to take a weapon or tool in hand. Only what you hold counts.';
    // a fight: the first few times, how dodging works
    if ((p.stats.dodges ?? 0) < 5 && run.enemies.some((e) => e.hp > 0 && e.s >= 1 && !ENEMY[e.k]!.npc && Math.hypot(e.x - p.x, e.y - p.y) < 10))
      return `Red marks on the ground follow you until the last moment. When one turns solid with a white edge, roll (${c.label('dodge')}): walking out is too slow.`;
    // something far above you close by
    const pl = playerLevel(run, p);
    if (run.enemies.some((e) => e.hp > 0 && !e.boss && Math.hypot(e.x - p.x, e.y - p.y) < 9 && enemyLevel(run, e) - pl >= B.level.red)) return 'A red level means it is 5 or more levels above you: you will barely scratch it, and it hits far harder. Come back in better gear.';
    if (!ec.axe) return 'Craft an axe and a pickaxe at the Workbench: better tools open up better trees and ore.';
    if (!has('forge') && run.t > 420) return 'The Forge needs a Briar Heart. Mini-bosses guard dens around this land (orange on your map once seen); their hearts also wake the land’s boss.';
    if (!has('bed') && run.t < 1500) return 'Build a Bed so you wake up at home, and a Campfire to heal and keep the dark back.';
    if (run.hunt < 0.03 && run.t > 240 && run.t < 420) return 'The bar at the top is Mister Hush hunting you. When he arrives, you cannot hurt him. Not yet.';
    return '';
  }

  // ---------------------------------------------------------------- per frame

  frame(dt: number, time: number): void {
    const app = this.app;
    const playing = !!app.run && !!app.session;
    // a guest still waiting for the host's world sees the HUD too, for the "stepping in" line
    this.hud.style.display = app.session && !MENUS_SOLID.has(this.panel) ? '' : 'none';
    if (!app.session) {
      if (this.bbar) {
        this.bbar.remove();
        this.bbar = null;
        this.barLives = [];
      }
    } else runLive(this.hudLives);
    this.acc += dt;
    if (this.acc >= 0.2) {
      this.acc = 0;
      if (this.panel) {
        const stale = this.panel in PANELS && (app.run !== this.built[0] || app.me !== this.built[1]);
        if (stale && !(app.run && app.me)) this.back();
        else if (stale || this.signature() !== this.sig) this.refresh();
        else runLive(this.lives);
      }
      // the build bar shows while build mode is on
      if (playing && app.build && !this.panel) {
        if (!this.bbar || this.bbar.dataset.sig !== app.buildSig()) {
          this.bbar?.remove();
          // the bar's cost chips keep themselves fresh on their own list
          const keep = resetLive();
          this.bbar = this.root.appendChild(buildBar(this, app));
          this.barLives = resetLive();
          setLive(keep);
          this.bbar.dataset.sig = app.buildSig();
        } else runLive(this.barLives);
      } else if (this.bbar) {
        this.bbar.remove();
        this.bbar = null;
        this.barLives = [];
      }
    }
    // walking away from a chest closes it
    if (this.panel === 'chest' && !chestInReach(app)) this.close();
    this.mapAcc += dt;
    if (playing && this.mapAcc > 0.25 && app.run && app.me) {
      this.mapAcc = 0;
      revealFog(app.profile, app.run, app.meId, app.me.x, app.me.y, performance.now());
      drawMini(this.mini, app.run, app.meId, time, app.me.x, app.me.y);
    }
  }

  /** where you are standing, for the music and the land name */
  biome(): number {
    const r = this.app.run;
    const p = this.app.me;
    return r && p ? Math.min(5, biomeAt(r.world.seed, Math.floor(p.x), Math.floor(p.y))) : 0;
  }
  biomeName(): string {
    return BIOMES[this.biome()]!.name;
  }
}

export type PanelFn = (ui: UI, app: App, arg: unknown) => HTMLElement;
/** windows that must be answered (no click-away, no closing with the menu key) */
const MENUS_MODAL = new Set<string>(['title', 'newgame', 'ascend', 'win', 'choose', 'caught']);
/** windows that hide the world behind them */
const MENUS_SOLID = new Set<string>(['ascend']);
export { BASE, PACTS };
