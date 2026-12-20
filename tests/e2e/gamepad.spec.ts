// A controller (stubbed navigator.getGamepads) can move, open menus, walk them, and close them.
import { expect, test, type Page } from '@playwright/test';

async function pad(page: Page, buttons: number[], axes: [number, number, number, number] = [0, 0, 0, 0], ms = 120): Promise<void> {
  await page.evaluate(([b, a]) => {
    const w = window as unknown as { __pad: { buttons: number[]; axes: number[] } };
    w.__pad.buttons = b as number[];
    w.__pad.axes = a as number[];
  }, [buttons, axes] as const);
  await page.waitForTimeout(ms);
  await page.evaluate(() => {
    const w = window as unknown as { __pad: { buttons: number[]; axes: number[] } };
    w.__pad.buttons = [];
    w.__pad.axes = [0, 0, 0, 0];
  });
  await page.waitForTimeout(80);
}

test('play with a controller', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'one size is enough');
  await page.addInitScript(() => {
    const w = window as unknown as { __pad: { buttons: number[]; axes: number[] } };
    w.__pad = { buttons: [], axes: [0, 0, 0, 0] };
    const make = () => ({
      id: 'Test pad', index: 0, connected: true, mapping: 'standard', timestamp: performance.now(),
      axes: w.__pad.axes,
      buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: w.__pad.buttons.includes(i), touched: false, value: w.__pad.buttons.includes(i) ? 1 : 0 })),
    });
    Object.defineProperty(navigator, 'getGamepads', { value: () => [make(), null, null, null] });
  });
  await page.goto('./?debug');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByRole('button', { name: 'New game' }).click();
  await page.getByRole('button', { name: 'Begin' }).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('#h-souls')).toBeVisible();

  // the left stick walks
  const y0 = await page.evaluate(() => (window as unknown as { __its: { run: { players: { me: { y: number } } } } }).__its.run.players.me.y);
  await pad(page, [], [0, -1, 0, 0], 500);
  const y1 = await page.evaluate(() => (window as unknown as { __its: { run: { players: { me: { y: number } } } } }).__its.run.players.me.y);
  expect(y1).toBeLessThan(y0 - 1);
  // the hints now name controller buttons
  await expect(page.locator('#h-btns')).toContainText('D-pad');

  // d-pad up opens the Soulstone shop; RB/LB switch tabs; B closes it
  await pad(page, [12]);
  await expect(page.getByRole('dialog', { name: 'The Soulstone' })).toBeVisible();
  await pad(page, [5]);
  await expect(page.locator('.tabs button.on')).toHaveText('Upgrades');
  await pad(page, [4]);
  await expect(page.locator('.tabs button.on')).toHaveText('Breakers');
  await pad(page, [1]);
  await expect(page.locator('[role=dialog]')).toHaveCount(0);

  // Start opens the pause menu; d-pad down then A picks the next button (Play with friends)
  await pad(page, [9]);
  await expect(page.getByRole('dialog', { name: 'Paused' })).toBeVisible();
  await pad(page, [13]);
  await pad(page, [0]);
  await expect(page.getByRole('dialog', { name: 'Play with friends' })).toBeVisible();
});
