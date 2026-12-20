// Five save files: each its own game with its own world; switching, starting and erasing from the title.
import { expect, test, type Page } from '@playwright/test';

const its = <T>(page: Page, fn: (w: any) => T): Promise<T> => page.evaluate(`(${fn.toString()})(window)`) as Promise<T>;

test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop', 'one size is enough'));

async function begin(page: Page): Promise<number> {
  await page.getByRole('button', { name: 'Begin' }).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('#cut')).toHaveCount(0);
  await expect(page.locator('#h-souls')).toBeVisible();
  return await its(page, (w) => w.__its.run.seed as number);
}

async function toTitle(page: Page): Promise<void> {
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Save and go to the title' }).click();
}

test('five saves, each with its own world', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./');
  await page.evaluate(() => localStorage.clear());
  await page.reload();

  await page.getByRole('button', { name: 'New game' }).click();
  const seed1 = await begin(page);
  await toTitle(page);

  // save 2 is empty: picking it starts a new game there
  await page.locator('[data-k="saves"]').click();
  await expect(page.locator('[data-k="save-2"]')).toContainText('Empty');
  await page.locator('[data-k="save-2"]').click();
  await page.locator('[data-k="share-1"]').click();
  const seed2 = await begin(page);
  expect(seed2).not.toBe(seed1);
  expect(await its(page, (w) => w.__its.run.split)).toBe(1);
  await toTitle(page);

  // back to save 1: it carries on where it was, in its own world
  await page.locator('[data-k="saves"]').click();
  await expect(page.locator('[data-k="save-1"]')).toContainText('Save 1 · Wanderer');
  await expect(page.locator('[data-k="save-2"]')).toContainText('Save 2 · Wanderer');
  await page.locator('[data-k="save-1"]').click();
  await page.getByRole('button', { name: /Continue/ }).click();
  expect(await its(page, (w) => w.__its.run.seed)).toBe(seed1);
  await toTitle(page);

  // a reload remembers which save is in use
  await page.locator('[data-k="saves"]').click();
  await page.locator('[data-k="save-2"]').click();
  await page.reload();
  await page.getByRole('button', { name: /Continue/ }).click();
  expect(await its(page, (w) => w.__its.run.seed)).toBe(seed2);
  await toTitle(page);

  // erasing takes two clicks and leaves the other saves alone
  await page.locator('[data-k="saves"]').click();
  await page.locator('[data-k="erase-2"]').click();
  await expect(page.locator('[data-k="save-2"]')).toContainText('Save 2 · Wanderer');
  await page.locator('[data-k="erase-2"]').click();
  await expect(page.locator('[data-k="save-2"]')).toContainText('Empty');
  await expect(page.locator('[data-k="save-1"]')).toContainText('Save 1 · Wanderer');
  expect(errors).toEqual([]);
});
