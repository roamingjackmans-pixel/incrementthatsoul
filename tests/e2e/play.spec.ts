// A first session as a player would have it: title, new game, the opening scene, striking the stone, the shop,
// crafting, building, the map, and the save surviving a reload.
import { expect, test, type Page } from '@playwright/test';

type Its = {
  run: { souls: number; earned: number; gens: Record<string, number>; world: { pieces: Record<string, { id: string }> }; players: Record<string, { x: number; y: number; bag: unknown[]; eq: { weapon: unknown }; bar: ({ k: string } | null)[] }> } | null;
  app: { renderer: { toPage(x: number, y: number): [number, number] }; ui: { panel: string } };
  debug(k: string, n?: number): void;
  intent(it: unknown): void;
};
const its = (page: Page) => page.evaluate(() => (window as unknown as { __its: Its }).__its.run);

async function newGame(page: Page): Promise<void> {
  await page.goto('./?debug');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByRole('button', { name: 'New game' }).click();
  await page.getByRole('textbox', { name: 'Your name' }).fill('Tester');
  await page.getByRole('button', { name: 'Begin' }).click();
  // the opening scene: one press moves on, Esc skips it
  await expect(page.locator('#cut')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#cut')).toHaveCount(0);
  await expect(page.locator('#h-souls')).toBeVisible();
}

test('a first session: strike, buy, craft, build, save', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await newGame(page);

  // walk to the Soulstone and click it
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(500);
  await page.keyboard.up('KeyW');
  const [sx, sy] = await page.evaluate(() => (window as unknown as { __its: Its }).__its.app.renderer.toPage(1024, 1023));
  for (let i = 0; i < 12; i++) {
    await page.mouse.click(sx, sy);
    await page.waitForTimeout(40);
  }
  const r1 = await its(page);
  expect(r1!.earned).toBeGreaterThanOrEqual(20);
  // holding the button on the stone keeps striking
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  await page.waitForTimeout(1300);
  await page.mouse.up();
  expect((await its(page))!.earned).toBeGreaterThanOrEqual(r1!.earned + 6);

  // buy an auto-breaker from the shop
  await page.keyboard.press('KeyU');
  await expect(page.getByRole('dialog', { name: 'The Soulstone' })).toBeVisible();
  await page.locator('[data-k="gen-sprite"]').click();
  await expect.poll(async () => (await its(page))!.gens.sprite ?? 0).toBe(1);
  await page.keyboard.press('Escape');
  await expect(page.locator('[role=dialog]')).toHaveCount(0);

  // materials, a workbench, a weapon
  await page.evaluate(() => {
    const w = (window as unknown as { __its: Its }).__its;
    w.debug('mats', 50);
    w.debug('souls', 1000);
    const p = w.run!.players.me!;
    // the debug materials overfill the backpack: give it room for what we craft
    (p as unknown as { packUp: number }).packUp = 400;
    w.intent({ t: 'build', id: 'bench', x: Math.floor(p.x) + 2, y: Math.floor(p.y) + 2 });
  });
  await expect.poll(async () => Object.values((await its(page))!.world.pieces).some((p) => p.id === 'bench')).toBe(true);
  await page.keyboard.press('KeyC');
  await expect(page.getByRole('dialog', { name: 'Workbench' })).toBeVisible();
  await page.locator('[data-k="craft-sword0"]').click();
  // a new weapon goes onto a free slot of the hand bar
  await expect.poll(async () => (await its(page))!.players.me!.bar.some((h) => h?.k === 'item')).toBe(true);
  await page.keyboard.press('Escape');
  await page.keyboard.press('KeyI');
  await expect(page.getByRole('dialog', { name: 'Gear' })).toBeVisible();
  await expect(page.locator('[data-k="bar-1"]')).not.toHaveAttribute('aria-label', /Empty/);
  await page.keyboard.press('Escape');
  // keys 1-8 switch what is in your hand
  await page.keyboard.press('Digit2');
  await expect.poll(async () => ((await its(page))!.players.me! as unknown as { hand: number }).hand).toBe(1);
  await expect(page.locator('[data-k="hand-2"]')).toHaveClass(/on/);
  await page.keyboard.press('Digit1');
  await expect.poll(async () => ((await its(page))!.players.me! as unknown as { hand: number }).hand).toBe(0);

  // build mode and the map open and close
  await page.keyboard.press('KeyB');
  await expect(page.locator('#buildbar')).toBeVisible();
  await page.keyboard.press('KeyB');
  await expect(page.locator('#buildbar')).toHaveCount(0);
  await page.keyboard.press('KeyM');
  await expect(page.getByRole('dialog', { name: 'Map' })).toBeVisible();
  await page.keyboard.press('Escape');

  // the save survives a reload
  const souls = (await its(page))!.earned;
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Save and go to the title' }).click();
  await page.reload();
  await page.getByRole('button', { name: 'Continue' }).click();
  const r2 = await its(page);
  expect(r2!.earned).toBeGreaterThanOrEqual(souls);
  expect(r2!.players.me!.bar.some((h) => h?.k === 'item')).toBe(true);
  expect(errors).toEqual([]);
  await page.screenshot({ path: `test-results/play-${test.info().project.name}.png` });
});

test('menus fit the screen and the controller can walk them', async ({ page }) => {
  await newGame(page);
  for (const key of ['KeyU', 'KeyC', 'KeyI', 'KeyJ', 'KeyM']) {
    await page.keyboard.press(key);
    const box = await page.locator('[role=dialog]').boundingBox();
    const vp = page.viewportSize()!;
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.y + box!.height).toBeLessThanOrEqual(vp.height + 1);
    expect(box!.x + box!.width).toBeLessThanOrEqual(vp.width + 1);
    await page.keyboard.press('Escape');
    await expect(page.locator('[role=dialog]')).toHaveCount(0);
  }
  // arrow keys move focus between buttons in a menu
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Paused' })).toBeVisible();
  const first = await page.evaluate(() => document.activeElement?.textContent);
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(150);
  const second = await page.evaluate(() => document.activeElement?.textContent);
  expect(second).not.toEqual(first);
});

test('title screen windows come back to the title', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  for (const name of [/^Achievements/, 'Settings', 'Sign in (optional)']) {
    await page.getByRole('button', { name }).click();
    await expect(page.locator('[role=dialog]')).toBeVisible();
    await page.keyboard.press('KeyU');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'New game' })).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test('what you gather shows in the corner', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'one size is enough');
  await page.goto('./?debug');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByRole('button', { name: 'New game' }).click();
  await page.getByRole('button', { name: 'Begin' }).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('#h-souls')).toBeVisible();
  // stand beside the nearest berry bush and punch it
  const at = await page.evaluate(async () => {
    const w = (window as any).__its;
    const path = '/games/incrementthatsoul/src/core/world.ts';
    const world = await import(/* @vite-ignore */ path);
    const me = w.run.players.me;
    for (let r = 3; r < 40; r++)
      for (let y = Math.floor(me.y) - r; y <= Math.floor(me.y) + r; y++)
        for (let x = Math.floor(me.x) - r; x <= Math.floor(me.x) + r; x++)
          if (world.objAt(w.run.world, x, y, w.run.t) === world.O.bush) {
            me.x = x - 0.6;
            me.y = y + 0.5;
            return [x, y] as [number, number];
          }
    return null;
  });
  expect(at).not.toBeNull();
  // let the camera catch up before aiming
  await page.waitForTimeout(600);
  const aim = await page.evaluate(([x, y]) => (window as any).__its.app.renderer.toPage(x + 0.5, y + 0.3) as [number, number], at!);
  await page.mouse.move(aim[0], aim[1]);
  await page.mouse.down();
  await expect(page.locator('#h-gains .gain').first()).toBeVisible({ timeout: 8000 });
  await page.mouse.up();
  await expect(page.locator('#h-gains .gain').first()).toContainText('+');
});

test('a Waystone shows only the other Waystones', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'one size is enough');
  await page.goto('./?debug');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByRole('button', { name: 'New game' }).click();
  await page.getByRole('button', { name: 'Begin' }).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('#h-souls')).toBeVisible();
  await page.evaluate(async () => {
    const w = (window as any).__its;
    const path = '/games/incrementthatsoul/src/core/world.ts';
    const world = await import(/* @vite-ignore */ path);
    for (const [x, y] of [[1030, 1030], [1200, 980], [900, 1150]]) w.run.world.pieces[world.key(x, y)] = { id: 'tele', o: 'me' };
    w.run.world.rev++;
    const me = w.run.players.me;
    me.x = 1030.5;
    me.y = 1031.2;
  });
  await expect(page.locator('#h-prompt')).toContainText('Travel', { timeout: 5000 });
  await page.keyboard.press('KeyE');
  await expect(page.getByRole('heading', { name: 'Travel by Waystone' })).toBeVisible();
  await expect(page.locator('[data-k^="tp-"]')).toHaveCount(2);
  await page.locator('[data-k="tp-1"]').click();
  await expect.poll(() => page.evaluate(() => Math.round((window as any).__its.run.players.me.x))).not.toBe(1030);
  // M still opens the full map
  await page.keyboard.press('KeyM');
  await expect(page.getByRole('heading', { name: 'Map' })).toBeVisible();
});

test('each station shows only what it makes', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'one size is enough');
  await page.goto('./?debug');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByRole('button', { name: 'New game' }).click();
  await page.getByRole('button', { name: 'Begin' }).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('#h-souls')).toBeVisible();
  await page.evaluate(async () => {
    const w = (window as any).__its;
    w.debug('mats', 50);
    w.debug('souls', 1e9);
    const path = '/games/incrementthatsoul/src/core/world.ts';
    const world = await import(/* @vite-ignore */ path);
    for (const [id, x] of [['bench', 1040], ['forge', 1060], ['pot', 1080]] as const) w.run.world.pieces[world.key(x, 1040)] = { id, o: 'me', hp: 900 };
    w.run.world.rev++;
  });
  const visit = async (x: number): Promise<{ title: string; groups: string[]; crafts: string[] }> => {
    await page.evaluate((x) => {
      const w = (window as any).__its;
      w.app.ui.close();
      w.run.players.me.x = x + 0.5;
      w.run.players.me.y = 1042;
    }, x);
    await page.waitForTimeout(250);
    await page.keyboard.press('KeyC');
    await expect(page.locator('#scrim h2')).toBeVisible();
    return page.evaluate(() => ({
      title: document.querySelector('#scrim h2')?.textContent ?? '',
      groups: [...document.querySelectorAll('#scrim .tabs button')].map((b) => b.textContent ?? ''),
      crafts: [...document.querySelectorAll('#scrim [data-k^="craft-"]')].map((b) => b.getAttribute('data-k')!.slice(6)),
    }));
  };
  const forge = await visit(1060);
  expect(forge.title).toBe('Forge');
  expect(forge.crafts.length).toBeGreaterThan(0);
  // the Forge only smelts
  expect(forge.crafts.every((id) => id.startsWith('bar'))).toBe(true);
  const pot = await visit(1080);
  expect(pot.title).toBe('Alchemy Pot');
  expect(pot.groups.every((g) => g === 'Potions' || g === 'Food')).toBe(true);
  expect(pot.crafts.some((id) => id.startsWith('bar'))).toBe(false);
  const bench = await visit(1040);
  expect(bench.title).toBe('Workbench');
  expect(bench.groups).not.toContain('Smelting');
  expect(bench.groups).not.toContain('Potions');
  // every piece of gear is made at the Workbench
  expect(bench.crafts.some((id) => id.startsWith('bar') || id.startsWith('potion'))).toBe(false);
  const hand = await visit(1120);
  expect(hand.title).toBe('Crafting by hand');
});

test('a storage chest holds what you carry', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'one size is enough');
  await page.goto('./?debug');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByRole('button', { name: 'New game' }).click();
  await page.getByRole('button', { name: 'Begin' }).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('#h-souls')).toBeVisible();
  await page.evaluate(async () => {
    const w = (window as any).__its;
    const path = '/games/incrementthatsoul/src/core/world.ts';
    const world = await import(/* @vite-ignore */ path);
    const me = w.run.players.me;
    me.mats = { wood0: 30, stone: 12 };
    w.run.world.pieces[world.key(1030, 1030)] = { id: 'chest', o: 'me' };
    w.run.world.rev++;
    me.x = 1030.5;
    me.y = 1031.6;
  });
  await expect(page.locator('#h-prompt')).toContainText('Open chest', { timeout: 5000 });
  await page.keyboard.press('KeyE');
  await expect(page.getByRole('heading', { name: 'Oak Chest' })).toBeVisible();
  await page.locator('[data-k="put-all"]').click();
  await expect.poll(() => page.evaluate(() => Object.keys((window as any).__its.run.players.me.mats).length)).toBe(0);
  await expect(page.locator('[data-k="take-wood0"]')).toBeVisible();
  await page.locator('[data-k="take-stone"]').click();
  await expect.poll(() => page.evaluate(() => (window as any).__its.run.players.me.mats.stone ?? 0)).toBe(12);
  // walking away closes it
  await page.evaluate(() => { (window as any).__its.run.players.me.x += 12; });
  await expect(page.getByRole('heading', { name: 'Oak Chest' })).toHaveCount(0);
});

test('you make your character, and change it later at a Mirror', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'one size is enough');
  await page.goto('./?debug');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByRole('button', { name: 'New game' }).click();
  await page.locator('[data-k="mk-tab-Hair"]').click();
  await page.locator('[data-k="mk-hair-next"]').click();
  await page.locator('[data-k="mk-hairCol-teal"]').click();
  // the choice keeps focus so a gamepad can keep pressing
  await expect(page.locator('[data-k="mk-hairCol-teal"]')).toBeFocused();
  await page.locator('[data-k="mk-tab-Extras"]').click();
  await page.locator('[data-k="mk-extra-next"]').click();
  await page.getByRole('button', { name: 'Begin' }).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('#h-souls')).toBeVisible();
  const look = () => page.evaluate(() => (window as any).__its.run.players.me.look);
  expect(await look()).toMatchObject({ hair: 'messy', hairCol: 'teal', extra: 'scarf' });
  // a Mirror next to you opens the maker on your look
  await page.evaluate(async () => {
    const w = (window as any).__its;
    const path = '/games/incrementthatsoul/src/core/world.ts';
    const world = await import(/* @vite-ignore */ path);
    const me = w.run.players.me;
    w.run.world.pieces[world.key(1030, 1030)] = { id: 'mirror', hp: 60, o: 'me' };
    w.run.world.rev++;
    me.x = 1030.5;
    me.y = 1031.6;
  });
  await expect(page.locator('#h-prompt')).toContainText('Change your look', { timeout: 5000 });
  await page.keyboard.press('KeyE');
  await expect(page.getByRole('dialog', { name: 'Mirror' })).toBeVisible();
  await page.locator('[data-k="mk-tab-Hair"]').click();
  await page.locator('[data-k="mk-hair-next"]').click();
  await page.getByRole('button', { name: 'Keep this look' }).click();
  await expect.poll(async () => (await look()).hair).toBe('slick');
  expect(await page.evaluate(() => (window as any).__its.profile.look.hair)).toBe('slick');
});
