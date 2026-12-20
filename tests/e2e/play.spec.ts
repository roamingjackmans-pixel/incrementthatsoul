// A first session as a player would have it: title, new game, the opening scene, striking the stone, the shop,
// crafting, building, the map, and the save surviving a reload.
import { expect, test, type Page } from '@playwright/test';

type Its = {
  run: { souls: number; earned: number; gens: Record<string, number>; world: { pieces: Record<string, { id: string }> }; players: Record<string, { x: number; y: number; bag: unknown[]; eq: { weapon: unknown } }> } | null;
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
    w.intent({ t: 'build', id: 'bench', x: Math.floor(p.x) + 2, y: Math.floor(p.y) + 2 });
  });
  await expect.poll(async () => Object.values((await its(page))!.world.pieces).some((p) => p.id === 'bench')).toBe(true);
  await page.keyboard.press('KeyC');
  await expect(page.getByRole('dialog', { name: 'Crafting' })).toBeVisible();
  await page.locator('[data-k="craft-sword0"]').click();
  await expect.poll(async () => (await its(page))!.players.me!.bag.length).toBe(1);
  await page.keyboard.press('KeyI');
  await expect(page.getByRole('dialog', { name: 'Gear' })).toBeVisible();
  await page.locator('.bag button').first().click();
  await page.locator('[data-k="a-on"]').click();
  await expect.poll(async () => !!(await its(page))!.players.me!.eq.weapon).toBe(true);
  await page.keyboard.press('Escape');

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
  expect(r2!.players.me!.eq.weapon).toBeTruthy();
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
