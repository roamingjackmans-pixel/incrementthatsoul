// The out-of-world windows: title, new game, pause, settings, account, friends, leaving a universe, the Echo tree,
// found notes and the ending.
import type { App } from '../app';
import { ACHIEVEMENTS } from '../data/achievements';
import { DIFFS, ECHOES } from '../data/economy';
import { ENDING_LINES, NOTES, TIPS, UNIVERSE_NAMES } from '../data/story';
import { buyEcho, echoCost, echoGain, echoOpen, respecEcho } from '../core/ascend';
import { FILES, hasFile, loadProfile } from '../core/save';
import type { Profile } from '../core/types';
import { ApiError, Api, getToken, setToken, type FriendsView } from '../net/api';
import { statusText } from '../net/sync';
import { LOOKS, heroSprite, iconUrl, spriteUrl } from '../render/actors';
import { fmt, fmtTime } from '../render/text';
import { h, img, live, liveText } from './dom';
import { win, type PanelFn, type UI } from './ui';

const VERSION = typeof __GAME_VERSION__ === 'string' ? __GAME_VERSION__ : 'dev';

function diffPicker(app: App, ui: UI): HTMLElement {
  return h('div', { class: 'grid diffs' }, DIFFS.map((d) => h('button', { class: `card ${app.profile.diff === d.id ? 'sel on' : ''}`, 'data-k': `diff-${d.id}`, click: () => {
    app.profile.diff = d.id;
    app.save();
    ui.refresh();
  } }, h('div', { class: 'grow' }, h('b', { style: `color:${d.c}`, text: `${d.id + 1}. ${d.name}` }), h('span', { class: 'dim', style: 'font-size:.82rem', text: d.blurb })),
    h('span', { class: 'dim', style: 'font-size:.72rem;text-align:right', text: `Echoes ×${d.echo}` }))));
}

/** how friends share the next world: chosen when it starts, fixed after */
function sharePicker(app: App, ui: UI): HTMLElement {
  const opt = (v: 0 | 1, name: string, blurb: string): HTMLElement => h('button', { class: `card grow ${app.profile.split === v ? 'sel on' : ''}`, 'data-k': `share-${v}`, click: () => {
    app.profile.split = v;
    app.save();
    ui.refresh();
  } }, h('div', { class: 'grow', style: 'text-align:left' }, h('b', { text: name }), h('div', { class: 'dim', style: 'font-size:.82rem', text: blurb })));
  return h('div', { class: 'col' },
    h('b', { text: 'When friends join this world' }),
    h('div', { class: 'row wrap' },
      opt(0, 'One camp', 'Everyone shares one Soulstone, one purse of souls, the materials and every workbench.'),
      opt(1, 'Own camps', 'Each player gets their own Soulstone and camp a short walk apart, and keeps their own souls and materials. Build your own workbenches, or form a guild to use each other’s and see each other on the map.')),
    h('div', { class: 'dim', style: 'font-size:.8rem', text: 'This can’t be changed once the world starts. The more players there are, the harder the world gets.' }));
}

// ------------------------------------------------------------------ title

const title: PanelFn = (ui, app) => {
  const p = app.profile;
  const run = p.run;
  const tip = TIPS[Math.floor(Math.random() * TIPS.length)] ?? '';
  const menu = h('div', { class: 'menu' });
  if (run) menu.appendChild(h('button', { class: 'go', 'data-first': '1', click: (e) => {
    const b = e.currentTarget as HTMLButtonElement;
    if (!app.sync.settled && app.sync.signedIn) {
      b.disabled = true;
      b.firstChild!.textContent = 'Checking your cloud save…';
    }
    void app.resume();
  } }, 'Continue', h('div', { class: 'dim', style: 'font-size:.75rem;font-weight:400', text: `${UNIVERSE_NAMES[Math.min(UNIVERSE_NAMES.length - 1, run.universe - 1)]} · ${DIFFS[run.diff]?.name} · ${fmtTime(run.t)}` })));
  else if (p.universes > 0) menu.appendChild(h('button', { class: 'go', 'data-first': '1', text: `Enter universe ${p.universes + 1}`, click: () => ui.open('ascend') }));
  else menu.appendChild(h('button', { class: 'go', 'data-first': '1', text: 'New game', click: () => ui.open('newgame') }));
  menu.append(
    h('button', { 'data-k': 'saves', click: () => ui.open('saves') }, 'Saves', h('div', { class: 'dim', style: 'font-size:.75rem;font-weight:400', text: `Playing save ${app.file + 1} of ${FILES}${used(p) ? ` · ${p.name}` : ''}` })),
    h('button', { text: 'Play with friends', click: () => ui.open('coop') }),
    p.universes > 0 || p.echoTotal > 0 ? h('button', { text: `Echoes (${fmt(p.echoes)})`, click: () => ui.open('ascend', { view: true }) }) : '',
    h('button', { text: `Achievements (${Object.keys(p.ach).length}/${ACHIEVEMENTS.length})`, click: () => ui.open('feats') }),
    h('button', { text: 'Settings', click: () => ui.open('settings') }),
    h('button', { click: () => ui.open('account') }, liveText(h('span'), () => (app.sync.user ? `Account: ${app.sync.user.name}` : 'Sign in (optional)'))));
  return h('div', { id: 'title' },
    h('h1', null, 'Increment That Soul', h('small', { text: 'Together!' })),
    menu,
    h('div', { class: 'box', style: 'max-width:520px;text-align:center;font-size:.9rem;color:var(--dim);padding:0 16px', text: tip }),
    h('div', { class: 'foot', text: `v${VERSION} · your save stays on this device${app.sync.user ? ' and in your account' : ''}` }));
};

/** a save with anything in it (a fresh file only counts once a game starts) */
function used(p: Profile | null): p is Profile {
  return !!p && (!!p.run || p.universes > 0 || p.totals.sec > 0);
}

const saves: PanelFn = (ui, app) => {
  const rows = [];
  for (let n = 0; n < FILES; n++) {
    const p = n === app.file ? app.profile : hasFile(n) ? loadProfile(n) : null;
    const has = used(p);
    const where = has ? (p.run ? `${UNIVERSE_NAMES[Math.min(UNIVERSE_NAMES.length - 1, p.run.universe - 1)]} (universe ${p.run.universe}) · ${DIFFS[p.run.diff]?.name ?? ''}` : `Between universes · ${p.universes} left behind`) : '';
    const pick = h('button', { class: `card grow ${n === app.file ? 'sel on' : ''}`, 'data-k': `save-${n + 1}`, 'data-first': n === app.file ? '1' : undefined, click: () => {
      app.useFile(n);
      ui.open(has ? 'title' : 'newgame');
    } }, h('div', { class: 'grow', style: 'text-align:left' },
      h('b', { text: `Save ${n + 1}${has ? ` · ${p.name}` : ''}` }),
      h('div', { class: 'dim', style: 'font-size:.82rem', text: has ? `${where} · ${fmtTime(p.totals.sec)} played · ${fmt(p.echoTotal)} Echoes · ${Object.keys(p.ach).length} achievements` : 'Empty: start a new game with its own new world' })));
    let sure = 0;
    const erase = has ? h('button', { class: 'warn small', 'data-k': `erase-${n + 1}`, 'aria-label': `Erase save ${n + 1}`, text: 'Erase', click: () => {
      sure++;
      if (sure === 1) erase!.textContent = 'Sure? Click again';
      else {
        app.eraseFile(n);
        ui.refresh();
      }
    } }) : null;
    rows.push(h('div', { class: 'row' }, pick, erase));
  }
  return win(ui, 'Saves', '', [
    h('div', { class: 'col' },
      h('div', { class: 'dim', style: 'font-size:.85rem', text: 'Five saves, each a whole game of its own: its own worlds, Echoes and achievements. Settings are shared.' }),
      ...rows,
      h('div', { class: 'row', style: 'justify-content:flex-end' }, h('button', { text: 'Back', 'data-back': '1', click: () => ui.open('title') }))),
  ]);
};

const newgame: PanelFn = (ui, app) => {
  const p = app.profile;
  const name = h('input', { value: p.name === 'Wanderer' && app.sync.user ? app.sync.user.name : p.name, maxlength: 16, 'aria-label': 'Your name', style: 'width:220px' });
  name.addEventListener('input', () => (p.name = name.value.trim().slice(0, 16) || 'Wanderer'));
  const looks = h('div', { class: 'looks' }, LOOKS.map((l, i) => h('button', { class: p.look === i ? 'on' : '', 'aria-label': l.name, 'data-k': `look-${i}`, click: () => {
    p.look = i;
    ui.refresh();
  } }, h('img', { src: spriteUrl(`hero-ui-${i}`, heroSprite(i, 1, 0, -1, -1, -1)), width: 48, height: 63, style: 'image-rendering:pixelated', alt: '' }))));
  return win(ui, 'A new beginning', '', [
    h('div', { class: 'col' },
      h('div', { class: 'row wrap' }, h('b', { text: 'Your name' }), name),
      h('b', { text: 'Your look' }), looks,
      h('b', { text: 'How hard should it be?' }),
      h('div', { class: 'dim', style: 'font-size:.85rem', text: 'You can pick again each time you start a new universe. Winning on a harder setting also counts for every easier one.' }),
      diffPicker(app, ui),
      sharePicker(app, ui),
      h('div', { class: 'row', style: 'justify-content:flex-end;margin-top:6px' }, h('button', { text: 'Back', 'data-back': '1', click: () => ui.open('title') }),
        h('button', { class: 'go', 'data-first': '1', text: 'Begin', click: () => {
          p.name = name.value.trim().slice(0, 16) || 'Wanderer';
          app.newGame();
        } }))),
  ], { noClose: true });
};

// ------------------------------------------------------------------ pause, settings

const menu: PanelFn = (ui, app) => {
  const run = app.run;
  const s = app.session;
  const guest = s?.mode === 'guest';
  return win(ui, 'Paused', 'narrow', [
    h('div', { class: 'col' },
      h('button', { class: 'go', 'data-first': '1', text: 'Back to the world', click: () => ui.close() }),
      h('button', { text: 'Play with friends', click: () => ui.open('coop') }),
      h('button', { text: 'Achievements', click: () => ui.open('feats') }),
      h('button', { text: 'Settings', click: () => ui.open('settings') }),
      h('button', { click: () => ui.open('account') }, app.sync.user ? `Account: ${app.sync.user.name}` : 'Sign in (optional)'),
      !guest && run && run.king === 1 && !run.won ? h('button', { class: 'warn', text: `Tear a way out of this universe (+${fmt(echoGain(run, 'tear'))} Echoes)`, click: () => ui.open('rift', { how: 'tear' }) }) : null,
      !guest && run?.won ? h('button', { text: 'Leave for a new universe', click: () => ui.open('rift', { how: 'win' }) }) : null,
      h('button', { text: guest ? 'Leave your friend’s world' : 'Save and go to the title', click: () => app.toTitle() }),
      h('div', { class: 'dim', style: 'font-size:.8rem;text-align:center', text: s?.mode === 'solo' ? 'The world waits while this menu is open.' : 'The world keeps going while you are in menus.' })),
  ]);
};

const settings: PanelFn = (ui, app) => {
  const st = app.profile.settings;
  const slider = (label: string, key: 'music' | 'sfx'): HTMLElement => {
    const i = h('input', { type: 'range', min: 0, max: 100, value: Math.round(st[key] * 100), 'aria-label': label, style: 'flex:1' });
    i.addEventListener('input', () => {
      st[key] = Number(i.value) / 100;
      app.applySettings();
      if (key === 'sfx') app.sfx('click');
    });
    return h('div', { class: 'row' }, h('span', { style: 'width:150px', text: label }), i);
  };
  const toggle = (label: string, key: 'shake' | 'motion' | 'numbers' | 'light' | 'assist' | 'hints', note: string): HTMLElement =>
    h('div', { class: 'row' }, h('button', { class: `small ${st[key] ? 'on' : ''}`, style: 'width:64px', 'data-k': `set-${key}`, text: st[key] ? 'On' : 'Off', 'aria-label': label, click: () => {
      st[key] = !st[key];
      app.applySettings();
      ui.refresh();
    } }), h('div', null, h('b', { text: label }), h('div', { class: 'dim', style: 'font-size:.8rem', text: note })));
  let sure = 0;
  const wipe = h('button', { class: 'warn small', text: 'Erase every save on this device', click: () => {
    sure++;
    if (sure === 1) wipe.textContent = 'Really erase everything? Click again.';
    else if (sure === 2) wipe.textContent = 'Last chance. All five saves, achievements and Echoes go.';
    else app.eraseAll();
  } });
  return win(ui, 'Settings', 'narrow', [
    h('div', { class: 'col' },
      slider('Music', 'music'), slider('Sound effects', 'sfx'),
      h('div', { class: 'row' }, h('span', { style: 'width:150px', text: 'Zoom' }), [-1, 0, 1, 2].map((z) => h('button', { class: `small ${st.zoom === z ? 'on' : ''}`, 'data-k': `zoom${z}`, text: z < 0 ? 'Far' : z === 0 ? 'Normal' : z === 1 ? 'Close' : 'Closer', click: () => {
        st.zoom = z;
        app.applySettings();
        ui.refresh();
      } }))),
      toggle('Screen shake', 'shake', 'The view jolts on heavy hits.'),
      toggle('Drifting weather', 'motion', 'Fireflies, snow, embers and ash in the air.'),
      toggle('Damage numbers', 'numbers', 'Numbers pop up for hits and souls.'),
      toggle('Night lighting', 'light', 'Darkness at night with glowing lights. Turn off on a slow computer.'),
      toggle('Aim help on a controller', 'assist', 'Attacks turn toward the nearest enemy when the right stick is at rest.'),
      toggle('Hints', 'hints', 'Short tips for your first hours.'),
      h('div', { class: 'card dim', style: 'font-size:.82rem' }, 'Keys: W A S D move · mouse aims, click attacks · Space rolls · Shift sprints · F or right-click uses your weapon’s skill · Q drinks a potion · E uses things · 1–8 or the wheel switch what is in your hand · U shop · C craft · B build · I gear · M map · J achievements. Controller: left stick moves, right stick aims, RT attacks, A rolls, B skill, X uses, Y potion, LB build, RB craft, D-pad left and right switch hands, D-pad up the shop, D-pad down your gear, Back the map.'),
      wipe,
      h('button', { 'data-first': '1', text: 'Done', click: () => (app.session ? ui.close() : ui.open('title')) })),
  ], { noClose: !app.session });
};

// ------------------------------------------------------------------ account and friends

const account: PanelFn = (ui, app) => {
  const back = (): void => (app.session ? ui.open('menu') : ui.open('title'));
  const msg = h('div', { class: 'bad', style: 'min-height:1.3em' });
  if (app.sync.user && getToken()) {
    const u = app.sync.user;
    return win(ui, 'Your account', 'narrow', [h('div', { class: 'col' },
      h('div', null, 'Signed in as ', h('b', { class: 'gold', text: u.name }), u.email ? h('span', { class: 'dim', text: ` (${u.email})` }) : null),
      liveText(h('div', { class: 'dim' }), () => statusText(app.sync.status)),
      h('div', { class: 'dim', style: 'font-size:.85rem', text: 'One account covers every game on josephjackman.com. Your save is kept on this device and in your account, so you can carry on anywhere.' }),
      h('div', { class: 'row wrap' },
        h('button', { text: 'Sync now', click: () => void app.sync.syncNow(true) }),
        h('button', { text: 'Friends', click: () => ui.open('coop') }),
        h('button', { class: 'warn', text: 'Sign out', click: () => void app.signOut().then(() => ui.refresh()) })),
      h('button', { 'data-first': '1', text: 'Back', click: back }))], { noClose: !app.session });
  }
  const mode = (ui.state.accMode as string) ?? 'in';
  const email = h('input', { type: 'email', placeholder: 'Email', autocomplete: 'email', 'aria-label': 'Email', value: (ui.state.accEmail as string) ?? '' });
  const pass = h('input', { type: 'password', placeholder: mode === 'reset' ? 'New password' : 'Password', autocomplete: mode === 'in' ? 'current-password' : 'new-password', 'aria-label': 'Password' });
  const name = h('input', { placeholder: 'Name other players see', maxlength: 24, 'aria-label': 'Name', value: app.profile.name });
  const code = h('input', { placeholder: 'Code from the email', inputmode: 'numeric', 'aria-label': 'Reset code' });
  email.addEventListener('input', () => (ui.state.accEmail = email.value));
  const go = async (): Promise<void> => {
    msg.className = 'dim';
    msg.textContent = 'One moment…';
    try {
      if (mode === 'forgot') {
        await Api.forgot(email.value.trim());
        ui.state.accMode = 'reset';
        ui.refresh();
        return;
      }
      const r = mode === 'in' ? await Api.login(email.value.trim(), pass.value) : mode === 'up' ? await Api.signup(email.value.trim(), pass.value, name.value.trim() || undefined) : await Api.reset(email.value.trim(), code.value.trim(), pass.value);
      setToken(r.token);
      await app.signedIn(r.user);
      ui.state.accMode = 'in';
      ui.refresh();
    } catch (e) {
      msg.className = 'bad';
      msg.textContent = e instanceof ApiError || e instanceof Error ? e.message : 'That did not work.';
    }
  };
  const tabBtn = (k: string, label: string): HTMLElement => h('button', { class: `small ${mode === k ? 'on' : ''}`, text: label, click: () => {
    ui.state.accMode = k;
    ui.refresh();
  } });
  const form = h('form', { class: 'col', onsubmit: (e: Event) => {
    e.preventDefault();
    void go();
  } },
    email, mode === 'up' ? name : null, mode === 'reset' ? code : null, mode !== 'forgot' ? pass : null,
    h('button', { class: 'go', type: 'submit', text: mode === 'in' ? 'Sign in' : mode === 'up' ? 'Create account' : mode === 'forgot' ? 'Email me a code' : 'Set new password' }), msg);
  return win(ui, 'Sign in', 'narrow', [h('div', { class: 'col' },
    h('div', { class: 'dim', style: 'font-size:.88rem', text: 'Optional. An account keeps your save in the cloud and lets you play with friends. The same sign-in works for every game on josephjackman.com.' }),
    h('div', { class: 'tabs' }, tabBtn('in', 'Sign in'), tabBtn('up', 'New account'), tabBtn('forgot', 'Forgot password')),
    form,
    h('button', { text: 'Back', 'data-back': '1', click: back }))], { noClose: !app.session });
};

/** own-camps worlds: invite, join and leave guilds (members use each other's stations and see each other on the map) */
function guildBox(app: App): HTMLElement {
  const box = h('div', { class: 'col' });
  let sig = '';
  const draw = (): void => {
    const run = app.run;
    const me = app.me;
    if (!run || !me) return;
    const others = Object.values(run.players).filter((q) => q.id !== me.id && q.on);
    const now = `${me.guild}|${(me.ginv ?? []).join()}|${others.map((q) => q.id + ':' + q.guild).join()}`;
    if (now === sig) return;
    sig = now;
    const mine = me.guild ? Object.values(run.players).filter((q) => q.guild === me.guild).map((q) => q.name) : [];
    box.replaceChildren(
      h('h3', { text: 'Guild' }),
      h('div', { class: 'dim', style: 'font-size:.85rem', text: 'Everyone here has their own camp. Guild members can use each other’s workbenches and other stations, and see each other on the map.' }),
      h('div', { text: mine.length > 1 ? `Your guild: ${mine.join(', ')}` : 'You are not in a guild.' }),
      ...others.map((q) => {
        const same = !!me.guild && q.guild === me.guild;
        const asked = !!q.guild && (me.ginv ?? []).includes(q.guild);
        return h('div', { class: 'card row' }, h('span', { class: 'grow', text: q.name }),
          same ? h('span', { class: 'good', text: 'In your guild' })
            : asked ? h('button', { class: 'small go', 'data-k': `guild-join-${q.id}`, text: `Join ${q.name}’s guild`, click: () => app.intent({ t: 'guild', op: 'accept', id: q.guild }) })
              : h('button', { class: 'small', 'data-k': `guild-invite-${q.id}`, text: 'Invite to your guild', click: () => app.intent({ t: 'guild', op: 'invite', id: q.id }) }));
      }),
      ...(others.length ? [] : [h('div', { class: 'dim', text: 'Nobody else is here right now.' })]),
      ...(me.guild ? [h('button', { class: 'small warn', 'data-k': 'guild-leave', text: 'Leave the guild', click: () => app.intent({ t: 'guild', op: 'leave' }) })] : []));
  };
  draw();
  live(draw);
  return box;
}

const coop: PanelFn = (ui, app) => {
  const back = (): void => (app.session ? ui.open('menu') : ui.open('title'));
  if (!app.sync.user || !getToken()) {
    return win(ui, 'Play with friends', 'narrow', [h('div', { class: 'col' },
      h('p', { text: 'Up to four of you can share one world: build a home together, fight together, and break the Soulstone together. It needs a free account so your friends can find you.' }),
      h('button', { class: 'go', 'data-first': '1', text: 'Sign in or make an account', click: () => ui.open('account') }),
      h('button', { text: 'Back', 'data-back': '1', click: back }))], { noClose: !app.session });
  }
  const link = app.link;
  const s = app.session;
  const msg = h('div', { class: 'bad', style: 'min-height:1.3em' });
  const say = (e: unknown): void => {
    msg.textContent = e instanceof Error ? e.message : String(e);
    // the window may be gone by now (opening my world closes it)
    if (!msg.isConnected) ui.toast(msg.textContent, true);
  };
  const col = h('div', { class: 'col' });
  if (s?.mode === 'host' && link.code) {
    col.append(
      h('div', { class: 'card center' }, h('div', { class: 'dim', text: 'Your world is open. Friends join with this code:' }), h('div', { style: 'font-size:2.6rem;letter-spacing:8px;color:var(--gold);font-weight:900', id: 'roomcode', text: link.code })),
      h('div', null, h('b', { text: 'Here now: ' }), liveText(h('span'), () => link.members.map((m) => m.name + (m.online ? '' : ' (away)')).join(', '))),
      h('button', { class: 'warn', text: 'Close the room (friends go home)', click: () => {
        app.leaveCoop();
        ui.refresh();
      } }));
  } else if (s?.mode === 'guest') {
    col.append(h('div', { class: 'card', text: 'You are visiting a friend’s world. What you gather and build stays in their world; your achievements are yours.' }),
      h('button', { class: 'warn', text: 'Leave their world', click: () => app.toTitle() }));
  } else {
    const code = h('input', { placeholder: '4-digit code', inputmode: 'numeric', maxlength: 6, 'aria-label': 'Room code', style: 'width:150px' });
    col.append(
      h('button', { class: 'go', 'data-first': '1', text: app.profile.run || app.session ? 'Open my world to friends' : 'Start a world and open it to friends', click: () => {
        msg.textContent = '';
        app.hostCoop().then(() => ui.open('coop'), say);
      } }),
      h('form', { class: 'row', onsubmit: (e: Event) => {
        e.preventDefault();
        msg.textContent = '';
        app.joinCoop(code.value).catch(say);
      } }, h('span', { text: 'Or join a friend:' }), code, h('button', { type: 'submit', text: 'Join' })));
  }
  col.append(msg);
  if (app.run?.split === 1 && app.me) col.append(guildBox(app));
  col.append(h('h3', { text: 'Friends' }));
  const list = h('div', { class: 'col' }, h('div', { class: 'dim', text: 'Loading…' }));
  col.appendChild(list);
  const show = (v: FriendsView): void => {
    list.replaceChildren();
    list.appendChild(h('div', { class: 'dim', style: 'font-size:.88rem' }, 'Your friend code: ', h('b', { class: 'gold', id: 'mycode', text: v.code }), '. Share it so friends can add you.'));
    for (const f of v.incoming) list.appendChild(h('div', { class: 'card row' }, h('span', { class: 'grow', text: `${f.name} wants to be friends` }), h('button', { class: 'small go', text: 'Accept', click: () => Api.acceptFriend(f.id).then((r) => show(r.view), say) })));
    for (const f of v.friends) {
      const hosting = s?.mode === 'host' && !!link.code;
      list.appendChild(h('div', { class: 'card row' }, h('span', { class: f.online ? 'good' : 'dim', text: f.online ? '●' : '○' }), h('span', { class: 'grow', text: `${f.name}${f.online ? (f.game ? ` · in ${f.game === 'its' ? 'this game' : 'another game'}` : ' · online') : ''}` }),
        hosting && f.online ? h('button', { class: 'small go', text: 'Invite', click: (e) => link.invite(f.id).then(() => ((e.target as HTMLElement).textContent = 'Invited'), say) }) : null,
        !s || s.mode === 'solo' ? h('button', { class: 'small', text: 'Join', disabled: !f.online, click: () => link.friendLobby(f.id).then((c) => app.joinCoop(c)).catch(say) }) : null,
        h('button', { class: 'small', text: '✕', 'aria-label': `Remove ${f.name}`, click: () => Api.removeFriend(f.id).then((r) => show(r.view), say) })));
    }
    if (!v.friends.length) list.appendChild(h('div', { class: 'dim', text: 'No friends added yet.' }));
    for (const f of v.outgoing) list.appendChild(h('div', { class: 'dim', style: 'font-size:.85rem', text: `Waiting for ${f.name} to accept.` }));
    const add = h('input', { placeholder: 'A friend’s code', 'aria-label': 'Friend code', style: 'width:170px' });
    list.appendChild(h('form', { class: 'row', onsubmit: (e: Event) => {
      e.preventDefault();
      Api.addFriend(add.value.trim()).then((r) => show(r.view), say);
    } }, add, h('button', { type: 'submit', class: 'small', text: 'Add friend' })));
  };
  Api.friends().then(show, (e) => {
    list.replaceChildren(h('div', { class: 'bad', text: e instanceof Error ? e.message : 'Could not load friends.' }));
  });
  app.onFriends = () => {
    // only while this window shows the list
    if (!list.isConnected) app.onFriends = null;
    else void Api.friends().then(show, () => {});
  };
  col.appendChild(h('button', { text: 'Back', 'data-back': '1', click: back }));
  return win(ui, 'Play with friends', 'narrow', [col], { noClose: !app.session });
};

/** an invite from a friend */
const invite: PanelFn = (ui, app, arg) => {
  const inv = arg as { fromName: string; code: string };
  return win(ui, 'An invitation', 'narrow', [h('div', { class: 'col' },
    h('p', { text: `${inv.fromName} is inviting you into their world.` }),
    app.session && app.session.mode !== 'guest' ? h('p', { class: 'dim', text: 'Your own world is saved first and waits for you.' }) : null,
    h('div', { class: 'row' }, h('button', { class: 'go', 'data-first': '1', text: 'Join them', click: () => {
      app.joinCoop(inv.code).catch((e) => ui.toast(e instanceof Error ? e.message : 'Could not join.', true));
    } }), h('button', { text: 'Not now', click: () => ui.back() })))]);
};

// ------------------------------------------------------------------ leaving a universe, and the Echo tree

const rift: PanelFn = (ui, app, arg) => {
  const run = app.run!;
  const how = ((arg as { how?: string } | null)?.how ?? 'rift') as 'rift' | 'tear' | 'win';
  const gain = echoGain(run, how);
  const text = how === 'tear' ? 'There is no gate. You can tear a hole with your hands, but it costs you: fewer Echoes than a proper Rift Gate would give.'
    : how === 'win' ? 'He is gone from this place. Other universes still have a Mister Hush, and children in a stone. You could go and do it again, stronger.'
      : 'The gate hums. On the other side is another universe: the same meadow, a new Soulstone at full strength, and a Mister Hush who has not found you yet.';
  return win(ui, how === 'win' ? 'Onward' : 'Leave this universe?', 'narrow', [h('div', { class: 'col' },
    h('p', { text }),
    h('div', { class: 'card center' }, h('div', { class: 'dim', text: 'You will carry with you' }), h('div', { style: 'font-size:2rem;color:#7ff6ff;font-weight:900' }, img(iconUrl('echo'), 32), ` ${fmt(gain)} Echoes`),
      h('div', { class: 'dim', style: 'font-size:.85rem', text: `from ${fmt(run.earned)} souls freed and ${Object.keys(run.bosses).length} bosses beaten` })),
    h('p', { class: 'dim', style: 'font-size:.88rem', text: 'Everything in this universe stays behind: souls, home, gear (except heirlooms), upgrades. Echoes, achievements and what you have learned come with you.' }),
    gain < 1 ? h('p', { class: 'bad', text: 'You have not freed enough souls here to carry any Echoes out. Stay a while longer.' }) : null,
    h('div', { class: 'row' }, h('button', { class: 'go', text: 'Step through', disabled: gain < 1 && how !== 'win', click: () => app.flee(how) }), h('button', { 'data-first': '1', text: 'Stay', click: () => ui.close() })))]);
};

const ascend: PanelFn = (ui, app, arg) => {
  const p = app.profile;
  const a = (arg ?? {}) as { gain?: number; how?: string; view?: boolean };
  const view = !!a.view || !!p.run;
  const head = a.gain !== undefined ? h('div', { class: 'card center' },
    h('b', { class: 'gold', text: a.how === 'caught' ? 'He caught you. You tore free with what you could hold.' : a.how === 'win' ? 'A universe set right.' : 'You slipped away before he found you.' }),
    h('div', { style: 'font-size:1.5rem;color:#7ff6ff' }, `+${fmt(a.gain)} Echoes`)) : null;
  const grid = h('div', { class: 'echo' });
  const cells: (HTMLElement | null)[][] = [];
  for (const e of ECHOES) {
    const lvl = p.echo[e.id] ?? 0;
    const open = echoOpen(p, e);
    const cost = echoCost(e, lvl);
    const maxed = lvl >= e.max;
    const b = h('button', { class: `card ${maxed ? 'max' : ''} ${open ? '' : 'lock'}`, 'data-k': `echo-${e.id}`, disabled: !open || maxed || p.echoes < cost,
      tip: () => h('div', null, h('b', { text: e.name }), h('div', { text: e.desc }), !open ? h('div', { class: 'bad', text: e.universes && p.universes < e.universes ? `Needs ${e.universes} universes behind you.` : `Needs ${ECHOES.find((x) => x.id === e.req)?.name}.` }) : null),
      click: () => {
        if (buyEcho(p, e.id)) {
          app.sfx('upgrade');
          app.save();
          ui.refresh();
        }
      } }, h('b', { text: e.name }), h('span', { class: 'dim', text: `${lvl}/${e.max}` }), maxed ? h('span', { class: 'good', text: 'Complete' }) : h('span', { class: p.echoes >= cost ? 'gold' : 'dim', text: `${fmt(p.echoes)}/${fmt(cost)} Echoes` }));
    (cells[e.at[1]] ??= [])[e.at[0]] = b;
  }
  for (const row of cells) for (let c = 0; c < 5; c++) grid.appendChild(row?.[c] ?? h('span'));
  const next = p.universes + 1;
  return win(ui, view ? 'Echoes' : 'Between universes', 'wide', [
    h('div', { class: 'col' }, head,
      h('div', { class: 'row wrap' }, img(iconUrl('echo'), 28), h('b', { style: 'font-size:1.4rem;color:#7ff6ff', text: `${fmt(p.echoes)} Echoes` }),
        h('span', { class: 'dim', text: `· ${p.universes} universe${p.universes === 1 ? '' : 's'} behind you · they last forever` }), h('span', { class: 'grow' }),
        h('button', { class: 'small', text: 'Take them all back', tip: 'Free. Try a different order.', disabled: view && !!p.run, click: () => {
          respecEcho(p);
          app.save();
          ui.refresh();
        } })),
      p.run ? h('div', { class: 'dim', text: 'What you buy now takes hold in your next universe.' }) : null,
      grid,
      view ? null : h('h3', { text: 'How hard should the next universe be?' }),
      view ? null : diffPicker(app, ui),
      view ? null : sharePicker(app, ui),
      h('div', { class: 'row', style: 'justify-content:flex-end' },
        view ? h('button', { 'data-first': '1', text: 'Back', 'data-back': '1', click: () => ui.open('title') })
          : h('button', { class: 'go', 'data-first': '1', text: `Enter universe ${next}: ${UNIVERSE_NAMES[Math.min(UNIVERSE_NAMES.length - 1, next - 1)]}`, click: () => app.beginUniverse() }))),
  ], { noClose: true });
};

// ------------------------------------------------------------------ notes and the ending

const note: PanelFn = (ui, _app, arg) => {
  const a = arg as { land?: number; i?: number; text?: string; title?: string };
  const list = NOTES[Math.min(NOTES.length - 1, a.land ?? 0)] ?? [];
  const text = a.text ?? list[(a.i ?? 0) % Math.max(1, list.length)] ?? '…';
  return win(ui, a.title ?? 'A note', 'narrow', [h('div', { class: 'col' }, h('div', { class: 'note', text }), h('button', { 'data-first': '1', text: 'Close', click: () => ui.close() }))]);
};

const winPanel: PanelFn = (ui, app) => {
  const run = app.run!;
  const p = app.profile;
  const kind = (run.won || 'slay') as 'slay' | 'banish' | 'unmake';
  return win(ui, kind === 'slay' ? 'Mister Hush is slain' : kind === 'banish' ? 'Mister Hush is banished' : 'Mister Hush is unmade', '', [
    h('div', { class: 'col' },
      h('div', { class: 'credits' }, (ENDING_LINES[kind] ?? []).map((l) => h('div', { text: l }))),
      h('div', { class: 'card stats' },
        ...([['Difficulty', DIFFS[run.diff]?.name ?? ''], ['Universes travelled', String(run.universe)], ['Time played', fmtTime(p.totals.sec)], ['Souls freed here', fmt(run.earned)], ['Children lit home', String(run.spirits)], ['Villagers freed', String(run.freed)],
          ['Achievements', `${Object.keys(p.ach).length} / ${ACHIEVEMENTS.length}`]] as const).flatMap(([k, v]) => [h('span', { class: 'dim', text: k }), h('b', { text: v })])),
      h('p', { class: 'dim center', text: 'There are two other ways to end him, nine other difficulties, and a Clean Stone that will never run dry.' }),
      h('div', { class: 'row center' }, h('button', { class: 'go', 'data-first': '1', text: 'Stay in this world', click: () => ui.close() }),
        // only the host can leave the universe
        app.session?.mode === 'guest' ? null : h('button', { text: 'Leave for a new universe', click: () => ui.open('rift', { how: 'win' }) }))),
  ], { noClose: true });
};

export const MENUS = { title, saves, newgame, menu, settings, account, coop, invite, rift, ascend, note, win: winPanel };
export { live };
