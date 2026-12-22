// The in-world windows: the Soulstone shop, crafting, gear, the map, achievements, and the build bar.
import type { App } from '../app';
import { ACHIEVEMENTS, type AchCat } from '../data/achievements';
import { B, TIER_NAMES } from '../data/balance';
import { MAT, MATS, BIOMES } from '../data/biomes';
import { GENS, PACTS, PATHS, UPGRADE, UPGRADES, type Eff } from '../data/economy';
import { AFFIX, BASE, PCT, QUALITY, STAT_NAME, WEAPONS, type Stat } from '../data/items';
import { PIECE, PIECES, type PieceDef } from '../data/pieces';
import { RECIPES, type Recipe, type Station } from '../data/recipes';
import { progress } from '../core/achievements';
import { buildBlock, pieceCost, pieceIndex } from '../core/build';
import { craftBlock, qualityCap, recipeCost, recipeSouls, rerollCost, stationsNear, temperCost } from '../core/craft';
import { genCost, genMax, pactReady, pathCost, sps, strikePower, upCost, upgradeUnlocked } from '../core/economy';
import { comfort, itemName, itemPower, itemStats, modsOf, pathRank, playerStats } from '../core/mods';
import { econOf, knowsPiece, knowsRecipe, mayUse } from '../core/camp';
import { C, W, key, unkey } from '../core/world';
import { SLOTS, type Item, type PlayerState, type Run, type Slot, type Store } from '../core/types';
import { handable, haveMat, heldWeapon, packCap, packUsed, stackOf, storeCap, storeUsed } from '../core/pack';
import { itemLevel, playerLevel } from '../core/level';
import { iconUrl, spriteUrl } from '../render/actors';
import { floorSprite, pieceSprite } from '../render/sprites';
import { fmt } from '../render/text';
import { h, img, live, liveText } from './dom';
import { drawMap, mapPoint, markAt, type MapMark } from './map';
import { win, type PanelFn, type UI } from './ui';
import { beasts } from './bestiary';

const matName = (id: string): string => MAT[id]?.name ?? id;
/** "1.2K/5K": what you hold of what a price asks. */
const have = (got: number, need: number): string => `${fmt(got)}/${fmt(need)}`;

/** "have/need" chips for a cost, souls first; red when you are short. Souls are asked live (prices follow your income);
 *  what you have counts your backpack and the chests you may use nearby. */
function costChips(run: Run, p: PlayerState, cost: Record<string, number>, souls: () => number, n = 1): HTMLElement {
  const ec = econOf(run, p.id);
  const box = h('span');
  const chips: [HTMLElement, () => boolean][] = [];
  if (souls() > 0) {
    const t = h('span');
    const el = h('span', { class: 'cost' }, img(iconUrl('souls'), 16), t);
    liveText(t, () => have(ec.souls, souls() * n));
    chips.push([el, () => ec.souls >= souls() * n]);
    box.appendChild(el);
  }
  for (const m in cost) {
    const need = cost[m]! * n;
    const el = h('span', { class: 'cost', tip: matName(m) }, img(iconUrl(m), 16));
    const t = el.appendChild(h('span'));
    chips.push([el, () => haveMat(run, p, m) >= need]);
    liveText(t, () => `${fmt(haveMat(run, p, m))}/${fmt(need)}`);
    box.appendChild(el);
  }
  live(() => {
    for (const [el, ok] of chips) el.classList.toggle('no', !ok());
  });
  return box;
}

function effText(e: Eff): string {
  const pct = (v: number): string => (v >= 2 ? `×${+v.toFixed(2)}` : v >= 1 ? `+${Math.round((v - 1) * 100)}%` : `−${Math.round((1 - v) * 100)}%`);
  switch (e.k) {
    case 'genAll': return `Auto-breakers ${pct(e.v)}`;
    case 'dmg': return `Damage ${pct(e.v)}`;
    case 'hp': return `Health ${pct(e.v)}`;
    case 'killSouls': return `Souls from kills ${pct(e.v)}`;
    case 'killStone': return 'Souls from kills also crack the Soulstone';
    case 'luck': return `Crafting luck +${e.v}`;
    case 'craftCost': return `Crafting souls ${pct(e.v)}`;
    case 'gather': return `Gathering ${pct(e.v)}`;
    case 'qcap': return 'Gear can be one quality finer';
    case 'autoStrike': return `The stone is struck ${e.v} more times a second while you stand by it`;
    case 'clickMul': return `Strikes ${pct(e.v)}`;
    case 'clickSps': return `Each strike also frees ${+(e.v * 100).toFixed(1)}% of what your auto-breakers earn in a second`;
    case 'genMul': return `${GENS.find((g) => g.id === e.id)?.name ?? 'Auto-breaker'}s ${pct(e.v)}`;
    case 'syn': return `${GENS.find((g) => g.id === e.id)?.name ?? 'Auto-breaker'}s grow with every ${GENS.find((g) => g.id === e.id2)?.name ?? 'other breaker'}`;
    case 'speed': return `Move speed ${pct(e.v)}`;
    case 'stam': return `Stamina ${pct(e.v)}`;
    case 'potion': return `Healing draughts ${pct(e.v)}`;
    case 'shop': return `Upgrades cost ${pct(e.v)}`;
    case 'pathCost': return `Path ranks cost ${pct(e.v)}`;
    case 'comfortMul': return `Comfort counts ${pct(e.v)}`;
    case 'cleanMul': return `The Clean Stone gives ${pct(e.v)}`;
    case 'strikeAll': return `Strikes on the Soulstone ${pct(e.v)}`;
    case 'soulAll': return `All souls ${pct(e.v)}`;
    case 'hunt': return `Mister Hush is ${Math.round((e.v - 1) * 100)}% slower to find you`;
    default: return `${e.k} ${pct(e.v)}`;
  }
}

function tabs(ui: UI, key: string, names: string[], def = names[0]!): [HTMLElement, string] {
  const cur = (ui.state[key] as string) ?? def;
  const el = h('div', { class: 'tabs' }, names.map((n) => h('button', { class: n === cur ? 'on' : '', text: n, 'data-k': `tab-${n}`, click: () => {
    ui.state[key] = n;
    ui.refresh();
  } })));
  return [el, names.includes(cur) ? cur : def];
}

// ------------------------------------------------------------------ the Soulstone shop

const shop: PanelFn = (ui, app) => {
  const run = app.run!;
  const p = app.me!;
  // in an own-camps world this is your camp; otherwise the whole world's purse
  const ec = econOf(run, p.id);
  const ready = pactReady(run, p.id);
  const [tabEl, tab] = tabs(ui, 'shopTab', ['Breakers', 'Upgrades', 'Paths', ready >= 0 ? 'Pact ★' : 'Pacts']);
  const head = h('div', { class: 'row wrap', style: 'margin-bottom:8px' },
    img(iconUrl('souls'), 24), liveText(h('b', { class: 'soul', style: 'font-size:1.3rem' }), () => fmt(ec.souls)),
    liveText(h('span', { class: 'dim' }), () => `+${fmt(sps(run, p.id))} a second · ${fmt(strikePower(run, p))} a strike · ${fmt(ec.earned)} freed here`));
  const body: Node[] = [head, tabEl];
  if (tab === 'Breakers') {
    const amt = (ui.state.buyN as number) ?? 1;
    body.push(h('div', { class: 'row', style: 'margin:8px 0' }, h('span', { class: 'dim', text: 'Buy' }),
      [1, 10, 100, -1].map((n) => h('button', { class: `small ${n === amt ? 'on' : ''}`, text: n < 0 ? 'Max' : `×${n}`, 'data-k': `amt${n}`, click: () => {
        ui.state.buyN = n;
        ui.refresh();
      } }))));
    const list = h('div', { class: 'col' });
    const m = modsOf(run, ec);
    GENS.forEach((g, i) => {
      const prev = GENS[i - 1];
      const shown = i === 0 || (ec.gens[g.id] ?? 0) > 0 || (prev && (ec.gens[prev.id] ?? 0) > 0) || ec.earned >= g.cost * 0.5;
      if (!shown) return;
      const own = h('div', { class: 'own' });
      const costEl = h('span', { class: 'cost' });
      const btn = h('button', { class: 'go', 'data-k': `gen-${g.id}`, click: () => {
        app.intent({ t: 'gen', id: g.id, n: amt });
      } }, 'Buy ', costEl);
      const each = h('span', { class: 'dim' });
      live(() => {
        const n = amt < 0 ? Math.max(1, genMax(run, g.id, p.id)) : amt;
        const cost = genCost(run, g.id, n, p.id);
        own.textContent = String(ec.gens[g.id] ?? 0);
        costEl.textContent = `${amt < 0 ? `×${n} ` : ''}${fmt(cost)}`;
        btn.disabled = cost > ec.souls;
        let mul = m.genMul[g.id] ?? 1;
        for (const s of modsOf(run, ec).syn) if (s.a === g.id) mul *= 1 + s.v * (ec.gens[s.b] ?? 0);
        each.textContent = `each frees ${fmt(g.sps * mul * modsOf(run, ec).genAll * modsOf(run, ec).soulAll)} a second`;
      });
      list.appendChild(h('div', { class: 'card gen' }, own, h('div', null, h('b', { text: g.name }), h('div', { class: 'dim', style: 'font-size:.85rem', text: g.desc }), each), btn));
    });
    body.push(list);
  } else if (tab === 'Upgrades') {
    const open = UPGRADES.filter((u) => !ec.ups.includes(u.id) && upgradeUnlocked(run, u, p.id)).sort((a, b) => a.cost - b.cost);
    const grid = h('div', { class: 'grid ups', style: 'margin-top:8px' });
    for (const u of open.slice(0, 60)) {
      const b = h('button', { class: 'card', 'data-k': `up-${u.id}`, click: () => app.intent({ t: 'up', id: u.id }) },
        h('div', { class: 'grow' }, h('b', { text: u.name }), h('span', { class: 'dim', style: 'font-size:.82rem', text: u.desc })),
        h('span', { class: 'cost' }, img(iconUrl('souls'), 16), fmt(upCost(run, u, p.id))));
      live(() => {
        const can = upCost(run, u, p.id) <= ec.souls;
        b.disabled = !can;
        b.classList.toggle('afford', can);
      });
      grid.appendChild(b);
    }
    body.push(open.length ? grid : h('p', { class: 'dim', text: 'Nothing new to buy yet. Upgrades appear as you free souls, own more auto-breakers, and beat bosses.' }));
    const bought = ec.ups.filter((u) => u[0] !== '@');
    if (bought.length) body.push(h('p', { class: 'dim', style: 'font-size:.85rem', text: `Bought (${bought.length}): ${bought.slice(-40).map((id) => UPGRADE[id]?.name ?? id).join(' · ')}` }));
  } else if (tab === 'Paths') {
    body.push(h('p', { class: 'dim', style: 'margin:8px 0', text: 'Three ways to grow, and any of them can carry you. Every Path climbs one shared price ladder: your next rank costs the same whichever Path it is in, so a first step into a new Path costs as much as going deeper. Choose where your ranks go with care.' }));
    const grid = h('div', { class: 'grid paths' });
    for (const path of PATHS) {
      const rank = pathRank(ec, path.id);
      const next = path.ranks[rank];
      const btn = h('button', { class: 'go', 'data-k': `path-${path.id}`, click: () => app.intent({ t: 'up', id: '@' + path.id }) });
      if (next) live(() => {
        const c = pathCost(run, path.id, p.id);
        btn.textContent = `Take rank ${rank + 1} · ${fmt(c)} souls`;
        btn.disabled = c > ec.souls;
      });
      grid.appendChild(h('div', { class: 'card col' },
        h('h3', { style: `color:${path.c}`, text: path.name }),
        h('div', { class: 'dim', style: 'font-size:.85rem', text: path.blurb }),
        h('div', { class: 'pips', style: `--c:${path.c}` }, path.ranks.map((_, i) => h('i', { class: i < rank ? 'f' : '' }))),
        h('div', null, rank ? h('b', { text: `${path.ranks[rank - 1]!.name} (rank ${rank})` }) : h('span', { class: 'dim', text: 'Not started' })),
        next ? h('div', { style: 'font-size:.85rem' }, h('div', { class: 'gold', text: `Next: ${next.name}` }), next.eff.map((e) => h('div', { text: '• ' + effText(e) }))) : h('div', { class: 'good', text: 'Mastered.' }),
        next ? btn : null));
    }
    body.push(grid);
  } else {
    if (ready >= 0) {
      const step = PACTS[ready]!;
      body.push(h('h3', { style: 'margin:10px 0 4px', text: step.title }), h('p', { class: 'dim', text: 'Swear one. It holds until you leave this universe, and the other two are lost.' }));
      body.push(h('div', { class: 'grid paths' }, step.options.map((o) => h('button', { class: 'card', style: 'flex-direction:column;align-items:flex-start', 'data-k': `pact-${o.id}`, click: () => {
        app.intent({ t: 'pact', id: o.id });
      } }, h('b', { class: 'gold', text: o.name }), h('span', { text: o.desc })))));
    } else {
      const nextStep = PACTS[ec.pacts.length];
      body.push(h('p', { class: 'dim', style: 'margin-top:10px', text: nextStep ? `The next Pact opens when you have freed ${fmt(nextStep.at)} souls in this universe.` : 'Every Pact is sworn.' }));
    }
    if (ec.pacts.length) body.push(h('div', { class: 'col' }, ec.pacts.map((id) => {
      const o = PACTS.flatMap((s) => s.options).find((x) => x.id === id);
      return h('div', { class: 'card' }, h('b', { class: 'gold', text: o?.name ?? id }), h('div', { text: o?.desc ?? '' }));
    })));
  }
  return win(ui, 'The Soulstone', '', body);
};

// ------------------------------------------------------------------ gear

function statLine(s: Stat, v: number): string {
  const n = PCT[s] ? `${v >= 10 ? Math.round(v) : +v.toFixed(1)}%` : fmt(v >= 100 ? Math.round(v) : +v.toFixed(1));
  return n;
}

/** what a piece is compared against: the weapon in hand, or what is worn in its slot (tools: nothing) */
function wornIn(p: PlayerState, it: Item): Item | null {
  const s = BASE[it.b]?.slot;
  return !s || s === 'tool' ? null : s === 'weapon' ? heldWeapon(p) : p.eq[s];
}

export function itemCard(it: Item, vs?: Item | null): HTMLElement {
  const base = BASE[it.b]!;
  if (base.tool) {
    const what = base.tool === 'axe' ? 'chops trees' : 'breaks rock and ore';
    return h('div', { class: 'itemcard' }, h('h4', { text: base.name }),
      h('div', { class: 'dim', style: 'font-size:.8rem;margin-bottom:4px' }, h('b', { class: 'lvtag', text: `Level ${itemLevel(it)}` }), ` · ${base.tool === 'axe' ? 'Axe' : 'Pickaxe'}, tier ${base.tier}`),
      h('div', { class: 'dim', style: 'font-size:.8rem', text: `In hand, it ${what} up to tier ${base.tier}. It is yours alone: everyone makes their own.` }));
  }
  const q = QUALITY[it.q]!;
  const el = h('div', { class: 'itemcard' }, h('h4', { style: `color:${q.c}`, text: itemName(it) }),
    h('div', { class: 'dim', style: 'font-size:.8rem;margin-bottom:4px' }, h('b', { class: 'lvtag', text: `Level ${itemLevel(it)}` }), ` · ${TIER_NAMES[base.tier]} · ${base.slot}${base.weapon ? ` · ${WEAPONS[base.weapon].name}` : ''} · power ${fmt(itemPower(it))}`));
  const mine = itemStats(it);
  const other = new Map<string, number>();
  if (vs) for (const [s, v] of itemStats(vs)) other.set(s, (other.get(s) ?? 0) + v);
  mine.forEach(([s, v], i) => {
    const isBase = i < base.stats.length;
    const roll = isBase ? (it.r[i] ?? 0.5) : (it.a[i - base.stats.length]?.[1] ?? 0.5);
    const d = vs ? v - (other.get(s) ?? 0) : 0;
    el.appendChild(h('div', { class: 'st' }, h('span', { class: isBase ? '' : 'soul' }, `${STAT_NAME[s]} `, h('span', { class: 'roll', title: `rolled ${Math.round(roll * 100)}%` }, h('i', { style: `width:${Math.round(roll * 100)}%` }))),
      h('span', null, statLine(s, v), vs && Math.abs(d) > 0.05 ? h('span', { class: d > 0 ? 'good' : 'bad', text: ` ${d > 0 ? '▲' : '▼'}` }) : null)));
  });
  if (base.weapon) el.appendChild(h('div', { class: 'dim', style: 'font-size:.8rem;margin-top:4px', text: `Skill: ${WEAPONS[base.weapon].skill.name}. ${WEAPONS[base.weapon].skill.desc}` }));
  if (it.a.length) el.appendChild(h('div', { class: 'dim', style: 'font-size:.78rem', text: it.a.map((a) => AFFIX[a[0]]?.name).filter(Boolean).join(' · ') }));
  return el;
}

const SLOT_NAME: Record<Slot, string> = { weapon: 'Weapon', offhand: 'Off hand', helm: 'Helm', chest: 'Chest', legs: 'Legs', trinket: 'Ring', charm: 'Charm' };

const ARMOUR: Slot[] = SLOTS.filter((x) => x !== 'weapon');

const gear: PanelFn = (ui, app) => {
  const run = app.run!;
  const p = app.me!;
  // in an own-camps world this is your camp; otherwise the whole world's purse
  const ec = econOf(run, p.id);
  app.newItems = 0;
  const bar = p.bar ?? [];
  const onBar = (uid: number | undefined): Item | null => {
    const x = bar.find((b) => b?.k === 'item' && b.it.uid === uid);
    return x?.k === 'item' ? x.it : null;
  };
  const selUid = ui.state.gearSel as number | undefined;
  const sel = p.bag.find((i) => i.uid === selUid) ?? Object.values(p.eq).find((i) => i?.uid === selUid) ?? onBar(selUid) ?? null;
  const worn = sel ? Object.values(p.eq).includes(sel) : false;
  const inBar = sel ? onBar(sel.uid) === sel : false;
  // weapons and tools go on the hand bar
  const isWeapon = (it: Item): boolean => handable(it);
  const versus = (it: Item): Item | null => wornIn(p, it);
  const pick = (it: Item | null): void => {
    ui.state.gearSel = it?.uid;
    ui.refresh();
  };
  const itemBtn = (it: Item, k: string): HTMLElement => h('button', { class: 'it', style: `border-color:${QUALITY[it.q]!.c}`, 'data-k': k, 'aria-label': itemName(it), tip: () => itemCard(it, worn || onBar(it.uid) === it ? null : versus(it)),
    click: () => pick(it), ondblclick: () => app.intent({ t: 'equip', uid: it.uid }) }, img(iconUrl(it.b), 32), it.l ? h('small', { text: `+${it.l}` }) : null, it.k ? h('span', { class: 'lk', text: '🔒' }) : null, sel === it ? h('small', { style: 'left:3px;right:auto;color:#ffd84a', text: '●' }) : null);
  // the hand bar: pick a weapon below, then a slot to put it there; or take a slot in hand
  const handRow = h('div', { class: 'hands' }, bar.map((x, i) => {
    const label = !x ? 'Empty' : itemName(x.it);
    const icon = !x ? null : img(iconUrl(x.it.b), 32);
    return h('div', { class: 'col center', style: 'gap:2px' },
      h('button', { class: `it ${i === p.hand ? 'sel' : ''} ${x ? '' : 'empty'}`, style: x && !BASE[x.it.b]?.tool ? `border-color:${QUALITY[x.it.q]!.c}` : '', 'data-k': `bar-${i + 1}`, 'aria-label': `Hand slot ${i + 1}: ${label}`,
        tip: x ? () => itemCard(x.it) : label,
        click: () => {
          // a weapon picked from the backpack goes into this slot; otherwise this slot is taken in hand (or picked to look at)
          if (sel && isWeapon(sel) && !inBar && !worn) {
            app.intent({ t: 'bar', i, uid: sel.uid });
            pick(null);
          } else if (x?.k === 'item' && sel !== x.it) pick(x.it);
          else app.intent({ t: 'hand', i });
        } }, icon ?? '', h('small', { style: 'left:3px;right:auto;top:1px;bottom:auto', text: String(i + 1) })),
      i === p.hand ? h('span', { class: 'good', style: 'font-size:.68rem', text: 'in hand' }) : h('span', { class: 'dim', style: 'font-size:.68rem', text: x ? '' : 'empty' }));
  }));
  const slots = h('div', { class: 'slots' }, ARMOUR.map((sl) => {
    const it = p.eq[sl];
    return h('div', { class: 'col center', style: 'gap:2px' }, it ? itemBtn(it, `eq-${sl}`) : h('button', { class: 'it empty', disabled: true, text: '—' }), h('span', { class: 'dim', style: 'font-size:.7rem', text: SLOT_NAME[sl] }));
  }));
  const st = playerStats(run, p);
  const stats = h('div', { class: 'stats card' },
    ...([['Your level', `${playerLevel(run, p)} (hand + helm, chest, legs)`], ['Damage', fmt(Math.round(st.dmg))], ['Attacks a second', st.rate.toFixed(2)], ['Health', fmt(Math.round(st.maxHp))], ['Armour', fmt(Math.round(st.armor))], ['Crit', `${Math.round(st.crit)}% for +${Math.round(st.critd)}%`],
      ['Move speed', st.speed.toFixed(1)], ['Crafting luck', String(Math.round(st.luck))], ['Strike bonus', `+${Math.round(st.click)}%`], ['Gathering', `×${st.gather.toFixed(2)}`], ['Comfort', `${comfort(run, ec)} (+${Math.round(comfort(run, ec) * 2)}% souls)`]] as const)
      .flatMap(([a, b]) => [h('span', { class: 'dim', text: a }), h('b', { text: b })]));
  const sorted = [...p.bag].sort((a, b) => itemPower(b) - itemPower(a));
  const bag = h('div', { class: 'bag' }, sorted.map((it) => itemBtn(it, `bag-${it.uid}`)));
  const anvil = stationsNear(run, p).has('anvil');
  const actions = h('div', { class: 'col' });
  if (sel) {
    const tc = temperCost(run, sel, p.id);
    const rc = rerollCost(run, sel, p.id);
    const shards = haveMat(run, p, 'shard');
    actions.append(itemCard(sel, worn || inBar ? null : versus(sel)),
      h('div', { class: 'row wrap' },
        worn ? h('button', { text: 'Take off', 'data-k': 'a-off', click: () => app.intent({ t: 'unequip', slot: BASE[sel.b]!.slot as Slot }) })
          : inBar ? h('button', { text: 'Back to the backpack', 'data-k': 'a-unbar', click: () => {
            app.intent({ t: 'bar', i: bar.findIndex((b) => b?.k === 'item' && b.it.uid === sel.uid) });
            pick(null);
          } })
            : h('button', { class: 'go', text: isWeapon(sel) ? 'Take in hand' : 'Put on', 'data-k': 'a-on', click: () => app.intent({ t: 'equip', uid: sel.uid }) }),
        isWeapon(sel) && !inBar && !worn ? h('span', { class: 'dim', style: 'font-size:.8rem', text: 'or pick a hand slot above to keep it there' }) : null,
        !worn && !inBar ? h('button', { text: sel.k ? 'Unlock' : 'Lock', 'data-k': 'a-lock', click: () => app.intent({ t: 'lock', uid: sel.uid }) }) : null,
        !worn && !inBar ? h('button', { class: 'warn', text: 'Salvage', 'data-k': 'a-salv', disabled: !!sel.k, tip: 'Break it down for Soul Shards.', click: () => {
          app.intent({ t: 'salvage', uid: sel.uid });
          pick(null);
        } }) : null),
      BASE[sel.b]?.tool ? '' : h('div', { class: 'row wrap' },
        h('button', { 'data-k': 'a-temper', disabled: !anvil || sel.l >= 10 || ec.souls < tc.souls || shards < tc.shards, tip: anvil ? 'Make every stat on it 6% stronger. Up to +10.' : 'Stand by a Soul Anvil.', click: () => app.intent({ t: 'temper', uid: sel.uid }) }, `Temper · ${fmt(tc.souls)} souls, ${tc.shards} shards`),
        h('button', { 'data-k': 'a-reroll', disabled: !anvil || ec.souls < rc.souls || shards < rc.shards, tip: anvil ? 'Roll every stat again. The quality stays.' : 'Stand by a Soul Anvil.', click: () => app.intent({ t: 'reroll', uid: sel.uid }) }, `Re-roll · ${fmt(rc.souls)} souls, ${rc.shards} shards`)));
  } else actions.appendChild(h('p', { class: 'dim', text: 'Pick a piece to see what it rolled. Double-click a weapon to take it in hand, or armour to put it on.' }));
  // what you carry
  const pm = p.mats ?? {};
  const eats = MATS.filter((m) => (m.kind === 'food' || m.kind === 'elixir') && (pm[m.id] ?? 0) > 0);
  const food = eats.length ? h('div', { class: 'row wrap' }, h('span', { class: 'dim', text: 'Eat or drink:' }), eats.map((m) => h('button', { class: 'small', 'data-k': `eat-${m.id}`, tip: m.desc ?? m.name, click: () => app.intent({ t: 'eat', id: m.id }) }, img(iconUrl(m.id), 16), ` ${m.name} ×${pm[m.id]}`))) : null;
  const mats = h('div', { class: 'mats' }, MATS.filter((m) => (pm[m.id] ?? 0) > 0).map((m) => {
    const n = h('b');
    liveText(n, () => fmt((p.mats ?? {})[m.id] ?? 0));
    return h('div', { tip: `${m.desc ?? m.name} (stacks of ${stackOf(m.id)})` }, img(iconUrl(m.id), 16), h('span', { class: 'grow', text: m.name }), n);
  }));
  const used = packUsed(run, p);
  const cap = packCap(run, p);
  return win(ui, 'Gear', 'wide', [
    h('div', { class: 'two' },
      h('div', { class: 'col' },
        h('h3', { style: 'margin:0', text: 'Hand bar' }),
        h('div', { class: 'dim', style: 'font-size:.8rem', text: `Keys 1–8 (or the wheel) switch what is in your hand. Only the weapon or tool in your hand counts: an axe for trees, a pickaxe for ore.` }),
        handRow,
        h('h3', { style: 'margin:6px 0 0', text: 'Worn' }), slots, stats, food),
      h('div', { class: 'col' },
        h('div', { class: 'row' }, h('h3', { class: `grow ${used >= cap ? 'bad' : ''}`, text: `Backpack ${used}/${cap}` }),
          h('button', { class: 'small warn', 'data-k': 'salv-all', tip: 'Salvages every unlocked Crude and Common piece in your backpack.', click: () => app.intent({ t: 'salvageAll', q: 1 }) }, 'Salvage Crude + Common'),
          h('button', { class: 'small warn', 'data-k': 'salv-fine', tip: 'Salvages every unlocked piece up to Fine.', click: () => app.intent({ t: 'salvageAll', q: 2 }) }, '…and Fine')),
        h('div', { class: 'dim', style: 'font-size:.8rem', text: used >= cap ? 'Full: nothing more can be picked up. Put things in a storage chest at home.' : 'Each piece of gear takes a slot; materials take a slot per stack.' }),
        bag, mats, actions)),
  ]);
};

// ------------------------------------------------------------------ storage chests

/** the chest window: what is in it and what you carry, side by side */
const chest: PanelFn = (ui, app) => {
  const run = app.run!;
  const p = app.me!;
  const [x, y] = ((ui.arg as { at?: [number, number] } | null)?.at ?? [0, 0]) as [number, number];
  const k = key(x, y);
  const pc = run.world.pieces[k];
  const def = pc ? PIECE[pc.id] : undefined;
  if (!pc || def?.store === undefined) return win(ui, 'Storage chest', 'narrow', [h('p', { class: 'dim', text: 'The chest is gone.' })]);
  const st: Store = run.world.store?.[k] ?? { mats: {}, items: [] };
  const cap = storeCap(run, k);
  const used = storeUsed(run, k);
  const pm = p.mats ?? {};
  const matRow = (id: string, n: number, act: HTMLElement): HTMLElement => h('div', { class: 'row', style: 'gap:6px' }, img(iconUrl(id), 16), h('span', { class: 'grow', text: matName(id) }), h('b', { text: fmt(n) }), act);
  const itemRow = (it: Item, act: HTMLElement): HTMLElement => h('div', { class: 'row', style: 'gap:6px', tip: () => itemCard(it) }, img(iconUrl(it.b), 16), h('span', { class: 'grow', style: `color:${QUALITY[it.q]!.c}`, text: itemName(it) }), act);
  const inside = h('div', { class: 'col', style: 'gap:3px' },
    ...Object.keys(st.mats).filter((m) => st.mats[m]! > 0).map((m) => matRow(m, st.mats[m]!, h('button', { class: 'small', 'data-k': `take-${m}`, text: 'Take', click: () => app.intent({ t: 'take', x, y, m }) }))),
    ...st.items.map((it) => itemRow(it, h('button', { class: 'small', 'data-k': `take-i${it.uid}`, text: 'Take', click: () => app.intent({ t: 'take', x, y, uid: it.uid }) }))));
  const carried = h('div', { class: 'col', style: 'gap:3px' },
    ...Object.keys(pm).filter((m) => pm[m]! > 0).map((m) => matRow(m, pm[m]!, h('button', { class: 'small', 'data-k': `put-${m}`, text: 'Put in', click: () => app.intent({ t: 'store', x, y, m }) }))),
    ...p.bag.map((it) => itemRow(it, h('button', { class: 'small', 'data-k': `put-i${it.uid}`, text: 'Put in', disabled: !!it.k, tip: it.k ? 'Locked pieces stay with you.' : '', click: () => app.intent({ t: 'store', x, y, uid: it.uid }) }))));
  return win(ui, def.name, 'wide', [
    h('div', { class: 'two' },
      h('div', { class: 'col' },
        h('div', { class: 'row' }, h('h3', { class: 'grow', style: 'margin:0', text: `In the chest ${cap === Infinity ? '' : `${used}/${cap}`}` }),
          h('button', { class: 'small', 'data-k': 'take-all', text: 'Take all that fits', disabled: !used, click: () => app.intent({ t: 'take', x, y }) })),
        used ? inside : h('p', { class: 'dim', text: 'Empty.' })),
      h('div', { class: 'col' },
        h('div', { class: 'row' }, h('h3', { class: `grow ${packUsed(run, p) >= packCap(run, p) ? 'bad' : ''}`, style: 'margin:0', text: `Backpack ${packUsed(run, p)}/${packCap(run, p)}` }),
          h('button', { class: 'small', 'data-k': 'put-stack', text: 'Stack', tip: 'Put in only what this chest already holds: your stone goes in if it has stone, the rest stays with you.', click: () => app.intent({ t: 'store', x, y, stack: 1 }) }),
          h('button', { class: 'small go', 'data-k': 'put-all', 'data-first': '1', text: 'Put everything in', click: () => app.intent({ t: 'store', x, y, all: 1 }) })),
        h('div', { class: 'dim', style: 'font-size:.8rem', text: 'Your hand bar and what you wear stay with you. Crafting and building near here can use what is in this chest.' }),
        carried)),
  ]);
};

/** is the chest a window was opened for still in reach? (walk away and it closes) */
export function chestInReach(app: App): boolean {
  const at = (app.ui.arg as { at?: [number, number] } | null)?.at;
  const p = app.me;
  return !!at && !!p && !!app.run?.world.pieces[key(at[0], at[1])] && Math.hypot(at[0] + 0.5 - p.x, at[1] + 0.5 - p.y) <= B.pack.reach + 0.5;
}

// ------------------------------------------------------------------ crafting

const STATION_NAME = { hand: 'By hand', bench: 'Workbench', forge: 'Forge', pot: 'Alchemy Pot', anvil: 'Soul Anvil' } as const;

function recipeIcon(r: Recipe): string {
  return r.out.gear ?? r.out.mat ?? r.id;
}

/** the station you are working at: the one you used, else the nearest you may use within reach; none means by hand */
export function stationAt(run: Run, p: { id: string; x: number; y: number }, at?: [number, number] | null): Station {
  if (at) {
    const pc = run.world.pieces[key(at[0], at[1])];
    const st = pc && PIECE[pc.id]?.station;
    if (st && mayUse(run, p.id, pc) && Math.abs(at[0] - Math.floor(p.x)) <= 5 && Math.abs(at[1] - Math.floor(p.y)) <= 5) return st;
  }
  let best: Station = 'hand';
  let bd = 1e9;
  for (const k in run.world.pieces) {
    const pc = run.world.pieces[k]!;
    const st = PIECE[pc.id]?.station;
    if (!st || !mayUse(run, p.id, pc)) continue;
    const [x, y] = unkey(k);
    if (Math.abs(x - Math.floor(p.x)) > 5 || Math.abs(y - Math.floor(p.y)) > 5) continue;
    const d = Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y);
    if (d < bd) {
      bd = d;
      best = st;
    }
  }
  return best;
}

const STATION_NOTE: Record<Station, string> = {
  hand: 'Away from a station you can only make a few simple things. Build a Workbench to craft gear, a Forge to smelt, and an Alchemy Pot to brew.',
  bench: 'The Workbench makes gear and tools. Smelt ore at a Forge; brew at an Alchemy Pot.',
  forge: 'The Forge smelts ore into bars. Make gear at a Workbench; brew at an Alchemy Pot.',
  pot: 'The Alchemy Pot brews draughts, stews and elixirs. Make gear at a Workbench; smelt at a Forge.',
  anvil: 'The Soul Anvil makes relics and soulforged bars. Temper and re-roll gear from the Gear window while you stand here.',
};

const craft: PanelFn = (ui, app) => {
  const run = app.run!;
  const p = app.me!;
  // in an own-camps world this is your camp; otherwise the whole world's purse
  const ec = econOf(run, p.id);
  const near = stationsNear(run, p);
  // only what this station makes (simple hand-made things also at a Workbench)
  const at = stationAt(run, p, (ui.arg as { at?: [number, number] } | null)?.at);
  const here = (r: Recipe): boolean => r.station === at || (r.station === 'hand' && (at === 'bench' || at === 'hand'));
  const allGroups = ['Weapons', 'Armour', 'Trinkets', 'Tools', 'Smelting', 'Potions', 'Food', 'Relics'] as const;
  const groups = allGroups.filter((g) => RECIPES.some((r) => r.group === g && here(r)));
  const [tabEl, tab] = tabs(ui, `craftTab-${at}`, groups.length ? [...groups] : ['Nothing']);
  const st = playerStats(run, p);
  const list = h('div', { class: 'grid ups', style: 'margin-top:8px' });
  // show what you could make now, plus the next tier to aim for
  const top = Math.min(7, ec.forge + 1 + (ec.pick > ec.forge ? 1 : 0));
  const rows = RECIPES.filter((r) => here(r) && r.group === tab && r.tier <= Math.max(1, top));
  // a recipe shows only once you have held every material it needs
  const known = rows.filter((r) => knowsRecipe(run, p.id, r.id));
  const hidden = rows.length - known.length;
  for (const r of known) {
    const why = h('span', { class: 'bad', style: 'font-size:.8rem' });
    const b = h('button', { class: 'go small', text: at === 'forge' ? 'Smelt' : at === 'pot' ? 'Brew' : 'Craft', 'data-k': `craft-${r.id}`, click: () => app.intent({ t: 'craft', id: r.id, n: 1 }) });
    const b5 = r.out.mat ? h('button', { class: 'small', text: '×5', 'data-k': `craft5-${r.id}`, click: () => app.intent({ t: 'craft', id: r.id, n: 5 }) }) : null;
    live(() => {
      const block = craftBlock(run, p, r, 1, near);
      b.disabled = !!block;
      if (b5) b5.disabled = !!craftBlock(run, p, r, 5, near);
      const t = block ?? '';
      if (why.textContent !== t) why.textContent = t;
    });
    const base = r.out.gear ? BASE[r.out.gear] : null;
    // the level it will come out at: its tier, plus its quality (Crude up to the best you can make)
    const lvLo = (tier: number): number => B.level.perLand * tier + B.level.item.base;
    list.appendChild(h('div', { class: 'card col', style: 'gap:4px' },
      h('div', { class: 'row' }, img(iconUrl(recipeIcon(r)), 32), h('div', { class: 'grow' }, h('b', { text: r.name }), h('div', { class: 'dim', style: 'font-size:.78rem', text: `${base ? `Level ${lvLo(base.tier)}–${lvLo(base.tier) + qualityCap(run, p.id)} · ` : ''}${STATION_NAME[r.station]}${base ? ` · ${base.stats.map((s) => STAT_NAME[s[0]]).join(', ')}` : r.out.mat ? ` · ${MAT[r.out.mat]?.desc ?? ''}` : ''}` })), b5, b),
      costChips(run, p, recipeCost(run, r, p.id), () => recipeSouls(run, r, p.id)), why));
  }
  const odds = h('div', { class: 'dim', style: 'font-size:.82rem;margin-top:6px', text: `Every piece of gear rolls its quality and each of its stats. Your crafting luck is ${Math.round(st.luck)}; the finest you can make in this universe is ${QUALITY[qualityCap(run, p.id)]!.name}.` });
  return win(ui, at === 'hand' ? 'Crafting by hand' : STATION_NAME[at], '', [
    h('p', { class: 'dim', style: 'margin:0 0 6px;font-size:.85rem', text: STATION_NOTE[at] }),
    groups.length > 1 ? tabEl : null, known.length ? list : h('p', { class: 'dim', text: 'Nothing here yet.' }),
    hidden ? h('p', { class: 'dim', style: 'font-size:.82rem', text: `${hidden} more ${hidden === 1 ? 'recipe' : 'recipes'} here will show once you have held every material ${hidden === 1 ? 'it needs' : 'they need'}.` }) : null, tab === 'Weapons' || tab === 'Armour' || tab === 'Trinkets' ? odds : null,
    app.lastItem ? h('div', { class: 'card', style: 'margin-top:8px' }, h('div', { class: 'dim', text: 'You just made:' }), itemCard(app.lastItem, wornIn(p, app.lastItem) === app.lastItem ? null : wornIn(p, app.lastItem))) : null,
  ]);
};

// ------------------------------------------------------------------ building

export function buildBar(ui: UI, app: App): HTMLElement {
  const run = app.run!;
  const p = app.me!;
  // in an own-camps world this is your camp; otherwise the whole world's purse
  const ec = econOf(run, p.id);
  const cats = ['Stations', 'Walls', 'Floors', 'Useful', 'Cosy'] as const;
  const cat = (ui.state.buildCat as PieceDef['cat']) ?? 'Stations';
  const info = h('div', { class: 'info' });
  const cur = PIECES.find((x) => x.id === app.build?.id);
  // a piece shows only once you have held every material it needs
  const shown = PIECES.filter((d) => d.cat === cat && knowsPiece(run, p.id, d.id));
  const hidden = PIECES.filter((d) => d.cat === cat).length - shown.length;
  const pieces = h('div', { class: 'pieces' }, shown.map((d) => {
    const locked = !!d.boss && !run.bosses[d.boss];
    const url = d.layer === 'floor' ? floorSprite(d.id, 0).toDataURL() : spriteUrl('piece:' + d.id, pieceSprite(d.id));
    return h('button', { class: `${app.build?.id === d.id ? 'on' : ''} ${locked ? 'lock' : ''}`, 'aria-label': d.name, tip: () => h('div', null, h('b', { text: d.name }), h('div', { text: locked ? 'A boss still guards this secret.' : d.desc }), costChips(run, p, pieceCost(run, d.id, p.id).mats, () => pieceCost(run, d.id, p.id).souls)),
      click: () => app.startBuild(d.id) }, h('img', { src: url, style: 'max-width:40px;max-height:40px;image-rendering:pixelated', alt: '' }), h('span', { text: d.name }));
  }));
  if (app.build?.remove) info.textContent = 'Removing: click a piece to take it down and get its materials back.';
  else if (cur) info.append(h('b', { text: cur.name + ' ' }), costChips(run, p, pieceCost(run, cur.id, p.id).mats, () => pieceCost(run, cur.id, p.id).souls), h('span', { class: 'dim', text: ` ${cur.desc}` }));
  else info.textContent = shown.length ? `Pick something to build.${hidden ? ` ${hidden} more will show once you have held what they need.` : ''}` : 'Nothing here yet: pieces show once you have held every material they need.';
  void buildBlock;
  void pieceIndex;
  return h('div', { id: 'buildbar', class: 'panel' },
    h('div', { class: 'row', style: 'margin-bottom:6px' }, h('div', { class: 'tabs' }, cats.map((c) => h('button', { class: `small ${c === cat ? 'on' : ''}`, text: c, click: () => {
      ui.state.buildCat = c;
      app.bumpBuild();
    } }))), h('span', { class: 'grow' }),
      h('button', { class: `small ${app.build?.remove ? 'on warn' : ''}`, click: () => app.toggleRemove() }, `Remove (${app.controls.label('remove')})`),
      h('button', { class: 'small', click: () => app.stopBuild() }, `Done (${app.controls.label('build')})`)),
    pieces, info);
}

// ------------------------------------------------------------------ the map

/** the closest the big map zooms: this many tiles across */
const MAP_MIN = 96;

const map: PanelFn = (ui, app) => {
  const run = app.run!;
  const p = app.me!;
  const cv = h('canvas', { id: 'bigmap', width: 768, height: 768 });
  const label = h('div', { class: 'dim', style: 'min-height:1.4em' });
  const atStone = pieceIndex(run.world).teles.some(([x, y]) => Math.hypot(p.x - x - 0.5, p.y - y - 0.5) < 2.2);
  // opened from a Waystone: only the other Waystones (and where you are), nothing else
  const travel = atStone && !!(ui.arg as { travel?: boolean } | null)?.travel;
  const here = (m: MapMark): boolean => Math.hypot(p.x - m.x, p.y - m.y) < 2.4;
  const only = travel ? (m: MapMark): boolean => m.kind === 'me' || (m.kind === 'tele' && !here(m)) : undefined;
  // zoom: the wheel (at the pointer), + and − (keys and buttons), a pinch; drag to look around. Kept while you play,
  // and centred on you again each time the map opens zoomed in.
  const view = (ui.state.mapView as [number, number, number] | undefined) ?? [C, C, W];
  ui.state.mapView = view;
  const fit = (): void => {
    view[2] = Math.max(MAP_MIN, Math.min(W, view[2]));
    const half = view[2] / 2;
    view[0] = Math.max(half, Math.min(W - half, view[0]));
    view[1] = Math.max(half, Math.min(W - half, view[1]));
  };
  if (ui.state.mapFor !== ui.opens) {
    ui.state.mapFor = ui.opens;
    if (view[2] < W) [view[0], view[1]] = [p.x, p.y];
  }
  fit();
  let pending = false;
  const draw = (): void => {
    pending = !drawMap(cv, run, app.meId, performance.now() / 1000, view, only);
  };
  const zoomAt = (wx: number, wy: number, f: number): void => {
    const span = view[2];
    const ns = Math.max(MAP_MIN, Math.min(W, span * f));
    view[0] = wx - (wx - view[0]) * (ns / span);
    view[1] = wy - (wy - view[1]) * (ns / span);
    view[2] = ns;
    fit();
    draw();
  };
  ui.state.mapZoom = (f: number): void => zoomAt(view[0], view[1], f);
  live(draw);
  // close-up tiles are painted a few at a time: keep drawing until they are all in
  const more = (): void => {
    if (!cv.isConnected) return;
    if (pending) draw();
    requestAnimationFrame(more);
  };
  requestAnimationFrame(more);
  cv.addEventListener('wheel', (e) => {
    e.preventDefault();
    const [wx, wy] = mapPoint(cv, e, view);
    zoomAt(wx, wy, Math.pow(1.0015, e.deltaY));
  }, { passive: false });
  // dragging, and pinching with two fingers
  const ptrs = new Map<number, { x: number; y: number }>();
  let moved = 0;
  cv.addEventListener('pointerdown', (e) => {
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try {
      cv.setPointerCapture(e.pointerId);
    } catch {
      /* a pointer the browser no longer tracks */
    }
    moved = 0;
  });
  cv.addEventListener('pointermove', (e) => {
    const last = ptrs.get(e.pointerId);
    if (!last) return;
    const r = cv.getBoundingClientRect();
    if (ptrs.size === 2) {
      const other = [...ptrs.entries()].find(([id]) => id !== e.pointerId)![1];
      const d0 = Math.hypot(last.x - other.x, last.y - other.y);
      const d1 = Math.hypot(e.clientX - other.x, e.clientY - other.y);
      if (d0 > 4 && d1 > 4) {
        const [wx, wy] = mapPoint(cv, { clientX: (e.clientX + other.x) / 2, clientY: (e.clientY + other.y) / 2 }, view);
        zoomAt(wx, wy, d0 / d1);
      }
      moved += 10;
    } else {
      const dx = e.clientX - last.x;
      const dy = e.clientY - last.y;
      moved += Math.abs(dx) + Math.abs(dy);
      view[0] -= (dx / r.width) * view[2];
      view[1] -= (dy / r.height) * view[2];
      fit();
      draw();
    }
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  });
  const lift = (e: PointerEvent): void => void ptrs.delete(e.pointerId);
  cv.addEventListener('pointerup', lift);
  cv.addEventListener('pointercancel', lift);
  cv.addEventListener('mousemove', (e) => {
    const m = markAt(cv, e, run, app.meId, only, view);
    label.textContent = m ? `${m.label}${m.done ? ' (done)' : ''}${m.kind === 'tele' && atStone ? ': click to travel' : ''}` : '';
  });
  const zoomRow = h('div', { class: 'row', style: 'gap:6px;justify-content:center' },
    h('button', { class: 'small', 'aria-label': 'Zoom out', text: `− (${app.controls.label('zoomOut') || '-'})`, click: () => zoomAt(view[0], view[1], 1.6) }),
    h('button', { class: 'small', 'aria-label': 'Zoom in', text: `+ (${app.controls.label('zoomIn') || '='})`, click: () => zoomAt(view[0], view[1], 1 / 1.6) }),
    h('button', { class: 'small', text: 'On me', click: () => {
      if (view[2] >= W) view[2] = W / 4;
      [view[0], view[1]] = [p.x, p.y];
      fit();
      draw();
    } }),
    h('button', { class: 'small', text: 'Whole map', click: () => zoomAt(C, C, W / view[2]) }));
  cv.addEventListener('click', (e) => {
    if (moved > 6) return;
    const m = markAt(cv, e, run, app.meId, only, view);
    if (m?.kind === 'tele' && atStone) {
      app.intent({ t: 'tp', x: Math.floor(m.x), y: Math.floor(m.y) });
      ui.close();
    }
  });
  const teles = pieceIndex(run.world).teles;
  if (travel) {
    const others = teles.map(([x, y], i) => [x, y, i] as const).filter(([x, y]) => Math.hypot(p.x - x - 0.5, p.y - y - 0.5) >= 2.2);
    const side = h('div', { class: 'col', style: 'min-width:220px' },
      h('p', { class: 'dim', style: 'margin:0', text: others.length ? 'Pick a Waystone to travel to it in a blink.' : 'There is nowhere to go yet: build another Waystone somewhere else.' }),
      others.map(([x, y, i]) => h('button', { class: 'small', 'data-k': `tp-${i + 1}`, text: `Waystone ${i + 1} · ${BIOMES[Math.min(5, Math.max(0, biomeIndex(run, x, y)))]!.name}`, click: () => {
        app.intent({ t: 'tp', x, y });
        ui.close();
      } })));
    return win(ui, 'Travel by Waystone', 'wide', [h('div', { class: 'row', style: 'align-items:flex-start;gap:14px' }, h('div', { class: 'col' }, cv, zoomRow, label), side)]);
  }
  const side = h('div', { class: 'col', style: 'min-width:220px' },
    h('p', { class: 'dim', style: 'margin:0', text: 'The Soulstone stands in the middle of six lands. The purple ring is the Hush, creeping in as Mister Hush gets closer.' }),
    h('h3', { text: 'Waystones' }),
    teles.length ? null : h('div', { class: 'dim', text: 'Build Waystones to travel between them in a blink.' }),
    atStone || !teles.length ? null : h('div', { class: 'dim', text: 'Stand on a Waystone to travel.' }),
    teles.map(([x, y], i) => h('button', { class: 'small', disabled: !atStone || Math.hypot(p.x - x - 0.5, p.y - y - 0.5) < 2.2, text: `Waystone ${i + 1} · ${BIOMES[Math.min(5, Math.max(0, biomeIndex(run, x, y)))]!.name}`, click: () => {
      app.intent({ t: 'tp', x, y });
      ui.close();
    } })),
    h('h3', { text: 'Lands' }),
    BIOMES.map((b) => h('div', { style: 'font-size:.85rem' }, h('span', { style: `color:${b.pal.gl}`, text: '■ ' }), b.name, run.bosses[b.boss] ? h('span', { class: 'good', text: ' · boss beaten' }) : null, run.shrines[b.id] ? h('span', { class: 'soul', text: ' · shrine lit' }) : null)));
  return win(ui, 'Map', 'wide', [h('div', { class: 'row', style: 'align-items:flex-start;gap:14px' }, h('div', { class: 'col' }, cv, zoomRow, label), side)]);
};

function biomeIndex(run: Run, x: number, y: number): number {
  const d = Math.hypot(x - 1024, y - 1024);
  let i = 0;
  for (const r of [150, 320, 500, 680, 850]) if (d > r) i++;
  void run;
  return i;
}

// ------------------------------------------------------------------ achievements

const CATS: AchCat[] = ['Soulstone', 'Combat', 'Crafting', 'Building', 'Exploring', 'Story', 'Ascension', 'Timing', 'Mastery', 'Together'];

const feats: PanelFn = (ui, app) => {
  const prof = app.profile;
  const run = app.run;
  const [tabEl, tab] = tabs(ui, 'featTab', ['All', ...CATS]);
  const got = Object.keys(prof.ach).length;
  const only = (ui.state.featOnly as string) ?? 'all';
  const list = ACHIEVEMENTS.filter((a) => (tab === 'All' || a.cat === tab) && (only === 'all' || (only === 'got') === !!prof.ach[a.id]));
  // close ones first, then earned, then the rest; secrets stay hidden until earned
  const scored = list.map((a) => ({ a, done: !!prof.ach[a.id], pr: prof.ach[a.id] ? 1 : progress(a.c, prof, run, app.me?.id) }));
  scored.sort((x, y) => (x.done === y.done ? y.pr - x.pr || x.a.tier - y.a.tier : x.done ? 1 : -1));
  const grid = h('div', { class: 'grid ach', style: 'margin-top:8px' }, scored.slice(0, 150).map(({ a, done, pr }) => {
    const secret = a.hidden && !done;
    return h('div', { class: `card ${done ? 'got' : ''}` }, h('span', { class: 'tier', text: '★'.repeat(a.tier) }), h('b', { text: secret ? '???' : a.name }), h('div', { class: done ? '' : 'dim', text: secret ? 'A secret. Keep playing.' : a.desc }),
      done || secret ? null : h('div', { class: 'bar xp' }, h('i', { style: `width:${Math.round(pr * 100)}%` })));
  }));
  return win(ui, 'Achievements', 'wide', [
    h('div', { class: 'row wrap', style: 'margin-bottom:6px' }, h('b', { class: 'gold', text: `${got} of ${ACHIEVEMENTS.length}` }),
      h('span', { class: 'dim', text: `Every one adds ${+(B.ach.souls * 100 * (run ? modsOf(run, econOf(run, app.me?.id)).achMul : 1)).toFixed(2)}% to all souls from your next universe on. A win on a harder difficulty also earns the easier ones.` }),
      h('span', { class: 'grow' }),
      (['all', 'todo', 'got'] as const).map((k) => h('button', { class: `small ${only === k ? 'on' : ''}`, text: k === 'all' ? 'All' : k === 'todo' ? 'To do' : 'Earned', 'data-k': `only-${k}`, click: () => {
        ui.state.featOnly = k;
        ui.refresh();
      } }))),
    tabEl, grid, scored.length > 150 ? h('p', { class: 'dim', text: `…and ${scored.length - 150} more. Pick a category to see them.` }) : null,
  ]);
};

export const PANELS = { shop, gear, craft, map, feats, chest, beasts };
