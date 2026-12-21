// A tab left open keeps running the version it loaded. Every few minutes (and whenever the tab comes back into view)
// this asks the site for its page, and if the game's script has changed since this tab loaded, offers a reload.
const EVERY = 5 * 60 * 1000;

function mine(): string {
  const s = [...document.querySelectorAll('script[src]')].map((e) => (e as HTMLScriptElement).src).find((u) => /\/assets\/index-[^/]+\.js/.test(u));
  return s ? /index-[^/]+\.js/.exec(s)![0] : '';
}

export function watchForUpdates(): void {
  if (import.meta.env.DEV) return;
  const have = mine();
  if (!have) return;
  let shown = false;
  let last = 0;
  const check = async (): Promise<void> => {
    if (shown || Date.now() - last < 30_000) return;
    last = Date.now();
    try {
      const res = await fetch(new URL('./', location.href).href, { cache: 'no-store' });
      if (!res.ok) return;
      const live = /index-[^/"']+\.js/.exec(await res.text())?.[0];
      if (!live || live === have) return;
      shown = true;
      const b = document.createElement('button');
      b.id = 'update';
      b.textContent = 'A new version is ready · Reload';
      b.style.cssText = 'position:fixed;left:50%;top:8px;transform:translateX(-50%);z-index:9999;padding:8px 14px;min-height:44px;font:inherit;font-weight:700;background:#3a2a1c;color:#ffd84a;border:2px solid #ffd84a;border-radius:8px;cursor:pointer';
      b.addEventListener('click', () => location.reload());
      document.body.appendChild(b);
    } catch {
      /* offline: try again later */
    }
  };
  setInterval(() => void check(), EVERY);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void check();
  });
}
