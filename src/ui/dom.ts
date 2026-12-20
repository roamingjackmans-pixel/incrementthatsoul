// Small helpers for the menus: build elements, keep labels fresh, show tooltips, and move focus with a controller.
type Kid = Node | string | number | null | undefined | false | Kid[];
interface Props {
  class?: string;
  text?: string;
  click?: (e: MouseEvent) => void;
  /** tooltip: text, or something to build when it opens */
  tip?: string | (() => Node | string);
  disabled?: boolean;
  style?: string;
  id?: string;
  title?: string;
  [attr: string]: unknown;
}

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props?: Props | null, ...kids: Kid[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (props)
    for (const k in props) {
      const v = props[k];
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') el.className = String(v);
      else if (k === 'text') el.textContent = String(v);
      else if (k === 'click') el.addEventListener('click', v as EventListener);
      else if (k === 'tip') setTip(el, v as string | (() => Node | string));
      else if (k === 'disabled') (el as unknown as HTMLButtonElement).disabled = !!v;
      else if (k === 'style') el.style.cssText = String(v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v as EventListener);
      else el.setAttribute(k, String(v));
    }
  add(el, kids);
  return el;
}

function add(el: Node, kids: Kid[]): void {
  for (const k of kids) {
    if (k === null || k === undefined || k === false) continue;
    if (Array.isArray(k)) add(el, k);
    else el.appendChild(k instanceof Node ? k : document.createTextNode(String(k)));
  }
}

export function clear(el: Element): void {
  while (el.firstChild) el.removeChild(el.firstChild);
}

export const img = (src: string, size = 32, cls = 'ico'): HTMLImageElement => h('img', { class: cls, src, width: size, height: size, alt: '', draggable: 'false' });

// ---- labels that keep themselves fresh while their panel is open

let updaters: (() => void)[] = [];
/** run fn now and on every refresh until the panel is rebuilt */
export function live(fn: () => void): void {
  updaters.push(fn);
  fn();
}
export function liveText(el: HTMLElement, fn: () => string): HTMLElement {
  let last = '';
  live(() => {
    const s = fn();
    if (s !== last) {
      last = s;
      el.textContent = s;
    }
  });
  return el;
}
export function resetLive(): (() => void)[] {
  const old = updaters;
  updaters = [];
  return old;
}
export function setLive(list: (() => void)[]): void {
  updaters = list;
}
export function runLive(list: (() => void)[]): void {
  for (const f of list) f();
}

// ---- tooltips

let tipEl: HTMLElement | null = null;
const tips = new WeakMap<Element, string | (() => Node | string)>();
function setTip(el: HTMLElement, t: string | (() => Node | string)): void {
  tips.set(el, t);
  el.addEventListener('mouseenter', () => showTip(el));
  el.addEventListener('mouseleave', hideTip);
  el.addEventListener('focus', () => showTip(el));
  el.addEventListener('blur', hideTip);
}
export function showTip(el: Element): void {
  const t = tips.get(el);
  if (!t) return;
  tipEl ??= document.body.appendChild(h('div', { class: 'tip', role: 'tooltip' }));
  clear(tipEl);
  // a tooltip is a snapshot: whatever it builds must not join (and pile up in) the open window's live list
  const keep = resetLive();
  const c = typeof t === 'function' ? t() : t;
  setLive(keep);
  tipEl.appendChild(c instanceof Node ? c : document.createTextNode(c));
  tipEl.style.display = 'block';
  const r = el.getBoundingClientRect();
  const tw = tipEl.offsetWidth;
  const th = tipEl.offsetHeight;
  let x = r.left + r.width / 2 - tw / 2;
  let y = r.top - th - 8;
  if (y < 6) y = r.bottom + 8;
  x = Math.max(6, Math.min(innerWidth - tw - 6, x));
  if (y + th > innerHeight - 6) y = Math.max(6, innerHeight - th - 6);
  tipEl.style.left = `${x}px`;
  tipEl.style.top = `${y}px`;
}
export function hideTip(): void {
  if (tipEl) tipEl.style.display = 'none';
}

// ---- moving between buttons with a controller or the arrow keys

function focusables(root: Element): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>('button:not([disabled]), input, select, [tabindex="0"]')].filter((e) => e.offsetParent !== null);
}

export function focusFirst(root: Element): void {
  const list = focusables(root);
  (root.querySelector<HTMLElement>('[data-first]') ?? list[0])?.focus({ preventScroll: true });
}

export function navigate(root: Element, dir: 'up' | 'down' | 'left' | 'right'): void {
  const list = focusables(root);
  if (!list.length) return;
  const cur = document.activeElement as HTMLElement | null;
  if (!cur || !root.contains(cur)) {
    list[0]!.focus();
    return;
  }
  const a = cur.getBoundingClientRect();
  const ax = a.left + a.width / 2;
  const ay = a.top + a.height / 2;
  let best: HTMLElement | null = null;
  let bs = Infinity;
  for (const el of list) {
    if (el === cur) continue;
    const b = el.getBoundingClientRect();
    const dx = b.left + b.width / 2 - ax;
    const dy = b.top + b.height / 2 - ay;
    const along = dir === 'left' ? -dx : dir === 'right' ? dx : dir === 'up' ? -dy : dy;
    const across = dir === 'left' || dir === 'right' ? Math.abs(dy) : Math.abs(dx);
    if (along < 4) continue;
    const score = along + across * 2.5;
    if (score < bs) {
      bs = score;
      best = el;
    }
  }
  if (best) {
    best.focus({ preventScroll: true });
    best.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
}

export function pressFocused(): void {
  const el = document.activeElement as HTMLElement | null;
  if (el && el !== document.body) el.click();
}

/** a bar that fills: returns the outer element and a setter (0..1) */
export function bar(cls: string): [HTMLElement, (v: number) => void] {
  const fill = h('i');
  const el = h('div', { class: `bar ${cls}` }, fill);
  let last = -1;
  return [el, (v) => {
    const p = Math.round(Math.max(0, Math.min(1, v)) * 1000) / 10;
    if (p !== last) {
      last = p;
      fill.style.width = `${p}%`;
    }
  }];
}
