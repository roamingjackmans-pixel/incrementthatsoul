// Two players in one world through the account server's relay: sign up, host, join by code, see each other.
// Needs Shoallhell's server on :3031 (npm run dev starts it); skipped when it isn't running.
import { expect, test, type Browser, type Page } from '@playwright/test';

type Its = { run: { souls: number; players: Record<string, { on: number; x: number; y: number; name: string; wait?: number; look: { hair: string } }> } | null; app: { session: { mode: string } | null } };
const its = (page: Page) => page.evaluate(() => (window as unknown as { __its: Its }).__its.run);

async function player(browser: Browser, name: string): Promise<Page> {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  await page.goto('./');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByRole('button', { name: 'Sign in (optional)' }).click();
  await page.getByRole('button', { name: 'New account' }).click();
  const email = `its-e2e-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.test`;
  await page.getByRole('textbox', { name: 'Email' }).fill(email);
  await page.getByRole('textbox', { name: 'Name' }).fill(name);
  await page.getByRole('textbox', { name: 'Password' }).fill(`e2e-${Math.random().toString(36).slice(2)}-Aa1!`);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText('Signed in as')).toBeVisible({ timeout: 15000 });
  await page.getByRole('button', { name: 'Back' }).click();
  return page;
}

test('host and guest share a world', async ({ browser, page }, info) => {
  test.skip(info.project.name !== 'desktop', 'one size is enough for the relay');
  const up = await page.request.get('http://localhost:3031/games/shoallhell/api/me').then((r) => r.status()).catch(() => 0);
  test.skip(up === 0, 'Shoallhell server is not running on :3031');

  const host = await player(browser, 'Hosty');
  await host.getByRole('button', { name: 'Play with friends' }).click();
  await host.getByRole('button', { name: /open it to friends/ }).click();
  const code = (await host.locator('#roomcode').textContent({ timeout: 15000 }))!.trim();
  expect(code).toMatch(/^\d{4,6}$/);
  // skip the opening scene, then close the window
  for (let i = 0; i < 4 && (await host.locator('#cut, [role=dialog]').count()) > 0; i++) {
    await host.keyboard.press('Escape');
    await host.waitForTimeout(150);
  }

  const guest = await player(browser, 'Guesty');
  await guest.getByRole('button', { name: 'Play with friends' }).click();
  await guest.getByRole('textbox', { name: 'Room code' }).fill(code);
  await guest.getByRole('button', { name: 'Join', exact: true }).click();

  // the guest gets the whole world, but is new to it: they make their character first while the world goes on
  await expect.poll(async () => Object.keys((await its(guest))?.players ?? {}).length, { timeout: 20000 }).toBe(2);
  await expect(guest.getByRole('dialog', { name: 'Make your character' })).toBeVisible({ timeout: 10000 });
  expect(Object.values((await its(host))!.players).filter((p) => p.on).length).toBe(1);
  await guest.click('[data-k="mk-tab-Hair"]');
  await guest.click('[data-k="mk-hair-next"]');
  await guest.getByRole('textbox', { name: 'Your name' }).fill('Wren');
  await guest.getByRole('button', { name: 'Step in' }).click();
  // the host sees them arrive, with the name and hair they chose
  await expect.poll(async () => Object.values((await its(host))!.players).filter((p) => p.on).length, { timeout: 20000 }).toBe(2);
  const arrived = Object.entries((await its(host))!.players).find(([id]) => id !== 'me')![1];
  expect(arrived.name).toBe('Wren');
  expect(arrived.look.hair).toBe('messy');
  await expect(guest.getByRole('dialog', { name: 'Make your character' })).toHaveCount(0);

  // the guest walks; the host sees it
  const before = await host.evaluate(() => {
    const r = (window as unknown as { __its: Its }).__its.run!;
    return Object.entries(r.players).find(([id]) => id !== 'me')![1].x;
  });
  await guest.keyboard.down('KeyD');
  await guest.waitForTimeout(900);
  await guest.keyboard.up('KeyD');
  await expect.poll(async () => host.evaluate(() => {
    const r = (window as unknown as { __its: Its }).__its.run!;
    return Object.entries(r.players).find(([id]) => id !== 'me')![1].x;
  }), { timeout: 10000 }).toBeGreaterThan(before + 1);

  // souls the host makes show up for the guest
  await host.evaluate(() => {
    const w = (window as unknown as { __its: { debug(k: string, n: number): void } }).__its;
    w.debug('souls', 12345);
  });
  await expect.poll(async () => (await its(guest))!.souls, { timeout: 10000 }).toBeGreaterThan(12000);
  await guest.screenshot({ path: 'test-results/coop-guest.png' });
  await host.screenshot({ path: 'test-results/coop-host.png' });
});
