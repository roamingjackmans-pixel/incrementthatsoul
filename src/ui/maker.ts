// The character maker: a turning, walking preview and every choice in src/data/looks.ts, in five tabs. It opens for
// a new game (inside "A new beginning"), for a friend stepping into a world for the first time, and at a Mirror.
// Everything is a <button> so a gamepad can walk it.
import type { App } from '../app';
import type { Look } from '../core/types';
import { LOOK_GROUPS, PARTS, lookCode, randomLook, type Part } from '../data/looks';
import { heroSprite } from '../render/hero';
import { h, live } from './dom';
import { win, type PanelFn, type UI } from './ui';

const K = 6;

/** the look being made, kept in the window's state (under its own key) so a refresh keeps it */
export function draftOf(ui: UI, slot: string, start: Look): Look {
  const k = `draft:${slot}`;
  let d = ui.state[k] as Look | undefined;
  if (!d) {
    d = { ...start };
    ui.state[k] = d;
  }
  return d;
}
export function dropDraft(ui: UI, slot: string): void {
  delete ui.state[`draft:${slot}`];
}

function preview(draft: Look): HTMLElement {
  const cv = h('canvas', { width: 18 * K, height: 26 * K, class: 'mk-hero', 'aria-hidden': 'true' }) as HTMLCanvasElement;
  const g = cv.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  let last = '';
  live(() => {
    const t = performance.now() / 1000;
    // toward you, right, away, left; walking every other turn
    const turn = Math.floor(t / 1.6) % 4;
    const walk = Math.floor(t / 3.2) % 2 === 1;
    const fr = walk ? [0, 1, 0, 2][Math.floor(t * 5) % 4]! : 0;
    const dir = [1, 0, 2, 0][turn]!;
    const flip = turn === 3;
    const sig = `${lookCode(draft)}:${dir}:${fr}:${flip}`;
    if (sig === last) return;
    last = sig;
    const s = heroSprite(draft, dir, fr, -1, -1, -1);
    g.clearRect(0, 0, cv.width, cv.height);
    g.save();
    if (flip) {
      g.translate(cv.width, 0);
      g.scale(-1, 1);
    }
    g.drawImage(s.cv, 0, 0, 18 * K, 26 * K);
    g.restore();
  });
  return cv;
}

function row(ui: UI, draft: Look, part: Part): HTMLElement {
  const set = (id: string): void => {
    draft[part.key] = id;
    ui.refresh();
  };
  const i = Math.max(0, part.opts.findIndex((o) => o.id === draft[part.key]));
  if (part.swatch)
    return h('div', { class: 'mk-row' }, h('span', { class: 'mk-label', text: part.label }),
      h('div', { class: 'mk-sw' }, part.opts.map((o) => h('button', {
        class: `sw ${o.id === draft[part.key] ? 'on' : ''}`, style: `background:${o.hex}`, 'aria-label': `${part.label}: ${o.label}`, tip: o.label,
        'data-k': `mk-${part.key}-${o.id}`, click: () => set(o.id),
      }))));
  const n = part.opts.length;
  return h('div', { class: 'mk-row' }, h('span', { class: 'mk-label', text: part.label }),
    h('button', { class: 'small', text: '◀', 'aria-label': `Previous ${part.label.toLowerCase()}`, 'data-k': `mk-${part.key}-prev`, click: () => set(part.opts[(i + n - 1) % n]!.id) }),
    h('b', { class: 'mk-val', text: part.opts[i]!.label }),
    h('button', { class: 'small', text: '▶', 'aria-label': `Next ${part.label.toLowerCase()}`, 'data-k': `mk-${part.key}-next`, click: () => set(part.opts[(i + 1) % n]!.id) }));
}

/** the preview, the dice and the tabs of choices, editing `draft` in place */
export function makerBody(ui: UI, draft: Look): HTMLElement {
  const tab = (ui.state.makerTab as string) ?? 'Body';
  const tabs = h('div', { class: 'tabs' }, LOOK_GROUPS.map((g) => h('button', { class: g === tab ? 'on' : '', text: g, 'data-k': `mk-tab-${g}`, click: () => {
    ui.state.makerTab = g;
    ui.refresh();
  } })));
  return h('div', { class: 'maker' },
    h('div', { class: 'mk-left' }, preview(draft),
      h('button', { class: 'small', text: '🎲 Surprise me', 'data-k': 'mk-dice', click: () => {
        // the dice are only for picking a look, never the rules, so they may use Math.random
        Object.assign(draft, randomLook(Math.random));
        ui.refresh();
      } })),
    h('div', { class: 'mk-right' }, tabs, h('div', { class: 'mk-rows' }, PARTS.filter((p) => p.group === tab).map((p) => row(ui, draft, p)))));
}

/** a friend's world, the first time you step in: make the character you will be there */
function joinPanel(ui: UI, app: App): HTMLElement {
  const p = app.profile;
  const draft = draftOf(ui, 'join', p.look);
  const host = Object.values(app.run?.players ?? {}).find((q) => q.id !== app.meId && q.on)?.name;
  const name = h('input', { value: (ui.state.joinName as string) ?? (p.name === 'Wanderer' && app.sync.user ? app.sync.user.name : p.name), maxlength: 16, 'aria-label': 'Your name', style: 'width:200px' }) as HTMLInputElement;
  name.addEventListener('input', () => (ui.state.joinName = name.value));
  return win(ui, 'Make your character', 'wide', [
    h('p', { class: 'dim', text: `${host ? `You are joining ${host}’s world.` : 'You are joining a friend’s world.'} Make the one you will be here; the world goes on while you do. Next time you come back, you keep them.` }),
    h('div', { class: 'row wrap' }, h('b', { text: 'Your name' }), name),
    makerBody(ui, draft),
    h('div', { class: 'row', style: 'justify-content:flex-end;margin-top:6px' },
      h('button', { text: 'Leave', click: () => app.toTitle() }),
      h('button', { class: 'go', 'data-first': '1', text: 'Step in', click: () => {
        app.finishLook({ ...draft }, name.value);
        dropDraft(ui, 'join');
        delete ui.state.joinName;
        ui.close();
      } })),
  ], { noClose: true });
}

/** at a Mirror: change how you look */
function mirrorPanel(ui: UI, app: App): HTMLElement {
  const me = app.me;
  const draft = draftOf(ui, 'mirror', me?.look ?? app.profile.look);
  return win(ui, 'Mirror', 'wide', [
    makerBody(ui, draft),
    h('div', { class: 'row', style: 'justify-content:flex-end;margin-top:6px' },
      h('button', { text: 'Cancel', 'data-back': '1', click: () => {
        dropDraft(ui, 'mirror');
        ui.back();
      } }),
      h('button', { class: 'go', 'data-first': '1', text: 'Keep this look', click: () => {
        app.finishLook({ ...draft }, me?.name ?? app.profile.name);
        dropDraft(ui, 'mirror');
        ui.close();
      } })),
  ]);
}

export const maker: PanelFn = (ui, app) => ((ui.arg as { mode?: string } | null)?.mode === 'mirror' ? mirrorPanel(ui, app) : joinPanel(ui, app));
