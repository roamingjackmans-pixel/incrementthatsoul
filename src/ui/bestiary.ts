// The Bestiary window: every creature you have seen and every item you have found, with where each comes from (what
// counts as seen and the wording of the sources: ./lore.ts). Nothing you have not met is listed.
import { MATS, matName } from '../data/biomes';
import { ENEMIES, type EnemyDef } from '../data/enemies';
import { BASE, BASES, TOOL_BASES } from '../data/items';
import { kindLevel } from '../core/level';
import { gearSources, landName, matSources } from './lore';
import { creatureSprite, iconUrl, spriteUrl } from '../render/actors';
import { h, img } from './dom';
import { win, type PanelFn, type UI } from './ui';

function tabs(ui: UI, key: string, names: string[]): [HTMLElement, string] {
  const cur = (ui.state[key] as string) ?? names[0]!;
  const el = h('div', { class: 'tabs' }, names.map((n) => h('button', { class: n === cur ? 'on' : '', text: n, 'data-k': `tab-${n}`, click: () => {
    ui.state[key] = n;
    ui.refresh();
  } })));
  return [el, names.includes(cur) ? cur : names[0]!];
}

function beastCard(d: EnemyDef, kills: number): HTMLElement {
  const spr = creatureSprite(d, 0).s;
  const big = Math.max(spr.cv.width, spr.cv.height);
  const size = Math.min(64, Math.max(32, big * 2));
  const what = d.boss ? (d.tier < 0 ? 'The one who hunts you' : `Master of ${landName(d.tier)}`) : d.mini ? `Mini-boss of ${landName(d.tier)}` : `A creature of ${landName(d.tier)}`;
  const drops = d.drops.map(([m, c, n]) => `${matName(m)}${c < 1 ? ` (${Math.round(c * 100)}%)` : ''}${n > 1 ? ` ×1–${n}` : ''}`);
  return h('div', { class: 'card beast' },
    h('div', { class: 'row', style: 'gap:10px;align-items:center' },
      h('img', { class: 'ico', src: spriteUrl(`beast:${d.id}`, spr), width: size, height: size, alt: '', style: 'object-fit:contain;image-rendering:pixelated' }),
      h('div', { class: 'col', style: 'gap:2px' }, h('b', { text: d.name }), h('span', { class: 'dim', style: 'font-size:.8rem', text: `${what}${d.tier >= 0 ? ` · level ${kindLevel(d, d.tier)}` : ''}` }))),
    drops.length ? h('div', { style: 'font-size:.82rem', text: `Drops: ${drops.join(', ')}` }) : null,
    d.mini ? h('div', { class: 'dim', style: 'font-size:.8rem', text: 'Lives in a den, comes back a day after it falls, and leaves a sigil to everyone near.' }) : null,
    h('div', { class: 'dim', style: 'font-size:.8rem', text: kills ? `Beaten ${kills} time${kills === 1 ? '' : 's'} in this world.` : 'Not yet beaten in this world.' }));
}

function itemCard(name: string, icon: string, lines: string[]): HTMLElement {
  return h('div', { class: 'card' },
    h('div', { class: 'row', style: 'gap:8px;align-items:center' }, img(icon, 24), h('b', { text: name })),
    ...lines.map((l) => h('div', { style: 'font-size:.82rem', text: l })));
}

export const beasts: PanelFn = (ui, app) => {
  const seen = app.profile.seen;
  const p = app.me;
  const [tabEl, tab] = tabs(ui, 'beastTab', ['Creatures', 'Items']);
  const body = h('div', { class: 'col' });
  if (tab === 'Creatures') {
    const met = ENEMIES.filter((d) => !d.npc && seen[`b_${d.id}`]);
    const all = ENEMIES.filter((d) => !d.npc).length;
    body.appendChild(h('p', { class: 'dim', style: 'margin:0', text: `${met.length} of ${all} met. Creatures show up here once you have seen one.` }));
    for (const t of [0, 1, 2, 3, 4, 5, -1]) {
      const here = met.filter((d) => (d.tier < 0 ? -1 : d.tier) === t).sort((a, b) => +!!a.boss - +!!b.boss || +!!a.mini - +!!b.mini);
      if (!here.length) continue;
      body.append(h('h3', { style: 'margin:6px 0 0', text: landName(t) }), h('div', { class: 'grid ach' }, here.map((d) => beastCard(d, p?.stats[`k_${d.id}`] ?? 0))));
    }
  } else {
    const mats = MATS.filter((m) => seen[`i_${m.id}`]);
    const gear = BASES.filter((b) => seen[`i_${b.id}`]);
    const tools = TOOL_BASES.filter((b) => seen[`i_${b.id}`]);
    const total = MATS.length + BASES.length + TOOL_BASES.length;
    body.appendChild(h('p', { class: 'dim', style: 'margin:0', text: `${mats.length + gear.length + tools.length} of ${total} found. Things show up here once you have carried one.` }));
    if (mats.length) body.append(h('h3', { style: 'margin:6px 0 0', text: 'Materials' }), h('div', { class: 'grid ach' }, mats.map((m) => itemCard(m.name, iconUrl(m.id), matSources(m)))));
    if (tools.length) body.append(h('h3', { style: 'margin:6px 0 0', text: 'Tools' }), h('div', { class: 'grid ach' }, tools.map((b) => itemCard(b.name, iconUrl(b.id), gearSources(b)))));
    if (gear.length) body.append(h('h3', { style: 'margin:6px 0 0', text: 'Gear' }), h('div', { class: 'grid ach' }, gear.map((b) => itemCard(b.name, iconUrl(b.id), gearSources(BASE[b.id]!)))));
  }
  return win(ui, 'Bestiary', 'wide', [tabEl, body]);
};
