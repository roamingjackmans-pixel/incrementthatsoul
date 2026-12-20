// Things that went wrong once: erasing a save, an invite on the title, friends left standing in a solo world, scenes
// that queue, the build bar's costs, a guest's open windows, Space on a menu button.
import { expect, test, type Page } from '@playwright/test';

const its = <T>(page: Page, fn: (w: any) => T): Promise<T> => page.evaluate(`(${fn.toString()})(window)`) as Promise<T>;

async function fresh(page: Page, q = '?debug'): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./' + q);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  return errors;
}

async function play(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'New game' }).click();
  await page.getByRole('button', { name: 'Begin' }).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('#cut')).toHaveCount(0);
  await expect(page.locator('#h-souls')).toBeVisible();
}

test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop', 'one size is enough'));

test('erasing all progress really erases it', async ({ page }) => {
  await fresh(page);
  await play(page);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Settings' }).click();
  const wipe = page.getByRole('button', { name: /Erase all progress/ });
  await wipe.click();
  await page.getByRole('button', { name: /Really erase/ }).click();
  await Promise.all([page.waitForEvent('load'), page.getByRole('button', { name: /Last chance/ }).click()]);
  await expect(page.getByRole('button', { name: 'New game' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Continue' })).toHaveCount(0);
});

test('turning down an invite on the title leaves you on the title', async ({ page }) => {
  await fresh(page, '');
  await its(page, (w) => w.__its.open('invite', { fromName: 'Pal', code: '1234' }));
  await page.getByRole('button', { name: 'Not now' }).click();
  await expect(page.getByRole('button', { name: 'New game' })).toBeVisible();
});

test('friends saved in a world are not standing in it when you play alone', async ({ page }) => {
  await fresh(page);
  await play(page);
  await its(page, (w) => {
    const r = w.__its.run;
    r.players.pal = { ...JSON.parse(JSON.stringify(r.players.me)), id: 'pal', name: 'Pal', on: 1 };
    w.__its.app.save();
  });
  await page.reload();
  await page.getByRole('button', { name: 'Continue' }).click();
  expect(await its(page, (w) => w.__its.run.players.pal.on)).toBe(0);
});

test('a scene that waited its turn still pauses the world', async ({ page }) => {
  await fresh(page);
  await play(page);
  await its(page, (w) => {
    w.__its.app.story('arrive');
    w.__its.app.story('flee', () => {}, true);
  });
  await page.keyboard.press('Escape');
  await expect(page.locator('#cut')).toHaveCount(1);
  const t0 = await its(page, (w) => w.__its.run.t);
  await page.waitForTimeout(600);
  expect(await its(page, (w) => w.__its.run.t)).toBe(t0);
});

test('the build bar keeps its costs up to date', async ({ page }) => {
  await fresh(page);
  await play(page);
  await its(page, (w) => w.__its.app.startBuild('campfire'));
  await expect(page.locator('#buildbar .info .cost.no').first()).toBeVisible();
  await its(page, (w) => w.__its.debug('mats', 500));
  await expect(page.locator('#buildbar .info .cost.no')).toHaveCount(0);
});

test('Space presses the focused menu button', async ({ page }) => {
  await fresh(page);
  await play(page);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Paused' })).toBeVisible();
  await page.getByRole('button', { name: 'Settings' }).focus();
  await page.keyboard.press('Space');
  await expect(page.getByRole('dialog', { name: 'Settings' })).toBeVisible();
});

test('a guest waiting for the world, and a guest\'s open shop, behave', async ({ page }) => {
  const errors = await fresh(page);
  await play(page);
  // swap in a guest session on a fake link: first with nothing from the host yet
  await its(page, (w) => {
    const app = w.__its.app;
    const S = app.session.constructor;
    const sent: unknown[] = [];
    const link = { members: [], sendHost: (m: unknown) => sent.push(m), sendTo() {}, sendAll() {}, leave() {} };
    w.__link = link;
    w.__host = app.session.run;
    app.session = S.guest(link, 'g1', 'Guest', 1);
  });
  await page.waitForTimeout(400);
  await page.keyboard.press('KeyU');
  await page.waitForTimeout(300);
  expect(errors).toEqual([]);
  await expect(page.locator('#h-net')).toContainText('Stepping into');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  // now the host's world arrives, with us in it; open the shop; the host's souls change and a new copy arrives
  const full = (souls: number) => its(page, (w) => {
    const r = JSON.parse(JSON.stringify(w.__host));
    r.players.g1 = { ...r.players.me, id: 'g1', name: 'Guest' };
    r.souls = (w as any).__souls;
    w.__link.onHostMsg({ t: 'full', world: true, r });
  });
  await its(page, (w) => ((w as any).__souls = 5));
  await full(5);
  await expect(page.locator('#h-souls')).toBeVisible();
  await page.keyboard.press('KeyU');
  await expect(page.getByRole('dialog', { name: 'The Soulstone' })).toBeVisible();
  await its(page, (w) => ((w as any).__souls = 98765));
  await full(98765);
  await expect(page.getByRole('dialog', { name: 'The Soulstone' }).locator('b.soul')).toHaveText(/98/);
  expect(errors).toEqual([]);
});
