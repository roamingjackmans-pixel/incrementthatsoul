// Keyboard + mouse and gamepad. Each frame the game asks for the held state (move, aim, attack, sprint) and the
// list of things pressed since last frame. Menus get the same presses as 'ui:*' so a controller can drive them.
export type Press =
  | 'dodge' | 'skill' | 'potion' | 'interact' | 'shop' | 'craft' | 'build' | 'gear' | 'map' | 'feats' | 'beasts' | 'menu' | 'back'
  | 'remove' | 'next' | 'prev' | 'place' | 'ui:up' | 'ui:down' | 'ui:left' | 'ui:right' | 'ui:ok' | 'ui:tabL' | 'ui:tabR' | 'zoomIn' | 'zoomOut'
  | 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6' | 'h7' | 'h8' | 'handNext' | 'handPrev';

const KEYS: Record<string, Press> = {
  Space: 'dodge', KeyF: 'skill', KeyQ: 'potion', KeyE: 'interact', KeyU: 'shop', Tab: 'shop', KeyC: 'craft', KeyB: 'build', KeyI: 'gear', KeyM: 'map', KeyJ: 'feats', KeyK: 'beasts', Escape: 'menu',
  // the hand bar
  Digit1: 'h1', Digit2: 'h2', Digit3: 'h3', Digit4: 'h4', Digit5: 'h5', Digit6: 'h6', Digit7: 'h7', Digit8: 'h8',
  Numpad1: 'h1', Numpad2: 'h2', Numpad3: 'h3', Numpad4: 'h4', Numpad5: 'h5', Numpad6: 'h6', Numpad7: 'h7', Numpad8: 'h8',
  KeyR: 'remove', Equal: 'zoomIn', Minus: 'zoomOut', NumpadAdd: 'zoomIn', NumpadSubtract: 'zoomOut',
};

export class Controls {
  /** what the player last touched: decides which button names the hints show */
  device: 'kbm' | 'pad' = 'kbm';
  mouseX = 0;
  mouseY = 0;
  mouseDown = false;
  /** true while a menu wants the keyboard and clicks (typing a name, a panel open) */
  uiOpen = false;
  private held = new Set<string>();
  private presses: Press[] = [];
  private padPrev: boolean[] = [];
  private padRepeat = 0;
  private padDir = '';
  /** stick values this frame */
  lx = 0;
  ly = 0;
  rx = 0;
  ry = 0;
  private padAtk = false;
  private padSprint = false;
  private clicked = 0;

  constructor(private canvas: HTMLElement) {
    window.addEventListener('keydown', (e) => {
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
      if (typing) {
        if (e.code === 'Escape') (e.target as HTMLElement).blur();
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      this.device = 'kbm';
      // in a window Tab moves between buttons, as on any page
      if (e.code === 'Tab' && this.uiOpen) return;
      if (e.code === 'Tab' || e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      if (e.repeat) return;
      this.held.add(e.code);
      const p = KEYS[e.code];
      if (p) this.presses.push(p);
      if (this.uiOpen) {
        // Space is held back from the page above, so it presses the focused button here
        if (e.code === 'Space') this.presses.push('ui:ok');
        if (e.code === 'ArrowUp') this.presses.push('ui:up');
        if (e.code === 'ArrowDown') this.presses.push('ui:down');
        if (e.code === 'ArrowLeft') this.presses.push('ui:left');
        if (e.code === 'ArrowRight') this.presses.push('ui:right');
      }
    });
    window.addEventListener('keyup', (e) => this.held.delete(e.code));
    window.addEventListener('blur', () => {
      this.held.clear();
      this.mouseDown = false;
    });
    canvas.addEventListener('mousemove', (e) => {
      this.mouseX = e.clientX;
      this.mouseY = e.clientY;
      this.device = 'kbm';
    });
    canvas.addEventListener('mousedown', (e) => {
      this.mouseX = e.clientX;
      this.mouseY = e.clientY;
      this.device = 'kbm';
      if (e.button === 0) {
        this.mouseDown = true;
        this.clicked++;
      } else if (e.button === 2) this.presses.push('skill');
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouseDown = false;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', (e) => this.presses.push(e.deltaY < 0 ? 'next' : 'prev'), { passive: true });
  }

  /** read the gamepad; call once a frame before using anything else */
  poll(dt: number): void {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let pad: Gamepad | null = null;
    for (const p of pads) if (p && p.connected && p.buttons.length >= 12) {
      pad = p;
      break;
    }
    this.lx = this.ly = this.rx = this.ry = 0;
    this.padAtk = this.padSprint = false;
    if (!pad) return;
    const dz = (v: number): number => (Math.abs(v) < 0.22 ? 0 : v);
    this.lx = dz(pad.axes[0] ?? 0);
    this.ly = dz(pad.axes[1] ?? 0);
    this.rx = dz(pad.axes[2] ?? 0);
    this.ry = dz(pad.axes[3] ?? 0);
    const b = pad.buttons.map((x) => x.pressed || x.value > 0.4);
    if (b.some(Boolean) || this.lx || this.ly || this.rx || this.ry) this.device = 'pad';
    const hit = (i: number): boolean => !!b[i] && !this.padPrev[i];
    this.padAtk = !!b[7] || !!b[5] && false;
    this.padSprint = !!b[6] || !!b[10];
    if (this.uiOpen) {
      if (hit(0)) this.presses.push('ui:ok');
      if (hit(1)) this.presses.push('back');
      if (hit(4)) this.presses.push('ui:tabL');
      if (hit(5)) this.presses.push('ui:tabR');
      if (hit(9)) this.presses.push('menu');
      // d-pad or stick, with repeat while held
      const dir = b[12] || this.ly < -0.5 ? 'ui:up' : b[13] || this.ly > 0.5 ? 'ui:down' : b[14] || this.lx < -0.5 ? 'ui:left' : b[15] || this.lx > 0.5 ? 'ui:right' : '';
      if (dir !== this.padDir) {
        this.padDir = dir;
        this.padRepeat = 0.35;
        if (dir) this.presses.push(dir as Press);
      } else if (dir) {
        this.padRepeat -= dt;
        if (this.padRepeat <= 0) {
          this.padRepeat = 0.12;
          this.presses.push(dir as Press);
        }
      }
    } else {
      if (hit(0)) this.presses.push('dodge');
      if (hit(1)) this.presses.push('skill');
      if (hit(2)) this.presses.push('interact');
      if (hit(3)) this.presses.push('potion');
      if (hit(4)) this.presses.push('build');
      if (hit(5)) this.presses.push('craft');
      if (hit(7)) this.presses.push('place');
      if (hit(8)) this.presses.push('map');
      // d-pad: up the shop, down your gear, left and right the hand bar
      if (hit(9)) this.presses.push('menu');
      if (hit(12)) this.presses.push('shop');
      if (hit(13)) this.presses.push('gear');
      if (hit(14)) this.presses.push('handPrev');
      if (hit(15)) this.presses.push('handNext');
      if (hit(11)) this.presses.push('remove');
    }
    this.padPrev = b;
  }

  /** movement, -1..1 */
  move(): [number, number] {
    if (this.uiOpen) return [0, 0];
    let x = this.lx;
    let y = this.ly;
    const h = this.held;
    if (h.has('KeyA') || h.has('ArrowLeft')) x -= 1;
    if (h.has('KeyD') || h.has('ArrowRight')) x += 1;
    if (h.has('KeyW') || h.has('ArrowUp')) y -= 1;
    if (h.has('KeyS') || h.has('ArrowDown')) y += 1;
    const l = Math.hypot(x, y);
    return l > 1 ? [x / l, y / l] : [x, y];
  }
  attack(): boolean {
    return !this.uiOpen && (this.mouseDown || this.padAtk);
  }
  sprint(): boolean {
    return !this.uiOpen && (this.held.has('ShiftLeft') || this.held.has('ShiftRight') || this.padSprint);
  }
  /** was the mouse clicked on the world since the last call? */
  takeClick(): number {
    const c = this.clicked;
    this.clicked = 0;
    return c;
  }
  take(): Press[] {
    const p = this.presses;
    this.presses = [];
    return p;
  }
  /** the word for a button, for on-screen hints */
  label(p: Press): string {
    const pad: Partial<Record<Press, string>> = { dodge: 'A', skill: 'B', interact: 'X', potion: 'Y', build: 'LB', craft: 'RB', shop: 'D-pad ↑', gear: 'D-pad ↓', map: 'Back', menu: 'Start', handNext: 'D-pad →', handPrev: 'D-pad ←', place: 'RT', remove: 'R3', back: 'B' };
    const kb: Partial<Record<Press, string>> = { dodge: 'Space', skill: 'F', interact: 'E', potion: 'Q', build: 'B', craft: 'C', shop: 'U', gear: 'I', feats: 'J', beasts: 'K', map: 'M', menu: 'Esc', place: 'Click', remove: 'R', back: 'Esc' };
    return (this.device === 'pad' ? pad[p] : kb[p]) ?? '';
  }
}
