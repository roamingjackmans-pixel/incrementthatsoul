# Increment That Soul: Together!

A 2D top-down survival base-builder fused with an idle clicker: strike the Cursed Soulstone for souls, build a home,
craft gear with rolled stats, fight through six lands, and flee across universes from the Hollow King. Vite +
TypeScript, Canvas 2D world, DOM menus, no framework. Game id `its`. Live at
https://josephjackman.com/games/incrementthatsoul/. Accounts, friends, cloud saves and co-op rooms are the shared
Shoallhell server (`C:\dev\Shoallhell`, routes `/its/me` and `/its/profile`). Rules: `docs/DESIGN.md`. Why things
are the way they are: `docs/DECISIONS.md`.

## Rules that are easy to break

- No `Math.random()` in `src/core` or `src/data`: rules use the seeded RNG (`src/core/rng.ts`) so co-op matches and
  runs resume exactly. Rendering and UI may use it for decoration.
- Game state and saves are plain JSON (no Maps, Sets or classes). Change the save shape → bump `PROFILE_VERSION` /
  `RUN_VERSION` in `src/core/ascend.ts` and add a migration in `src/core/save.ts`. Never wipe a save that failed to load.
- Content is data (`src/data/*`). Systems never special-case an id.
- Every tuned number lives in `src/data/balance.ts`. Re-run `npm run balance` after changing it.
- Only the host runs the rules (`src/core/sim.ts` via `src/game/session.ts`). Guests send intents and their own
  position; state crosses the relay whole. New player actions are new `Intent` kinds, applied in `applyIntent`.
- Canvas: no `filter` or `shadowBlur`, pre-render static layers (ground chunks, sprites), no per-frame gradients, no
  mostly-transparent full-screen layer every frame (the night sheet is half-res and skipped by day).
- Nothing is earned while the game is closed. A hidden tab runs `idleStep` (the hunt stops short of 100%).
- Story scenes never show harm to children: the `cutBlack` shot goes black before the blow.
- Menus are all `<button>`s so the gamepad can walk them (`src/ui/dom.ts` navigate).

## Commands (PowerShell)

```powershell
npm install; npm run dev
```
```powershell
npm run typecheck; npm test
```
```powershell
npm run test:e2e
```
```powershell
npm run balance
```

`npm run dev` starts Shoallhell's server on :3031 when `..\Shoallhell` exists, and Vite on :5196.

## Dev flags and handle

- `?debug`: turns on debug intents in your own world.
- `?slot=2`: a second save slot and a second sign-in (for testing co-op in two tabs).
- `window.__its`: `app`, `run`, `profile`, `intent(it)`, `debug(kind, n)` (souls, stone, mats, hunt, time, god, tools,
  bosses, shrines, kill, spawn, tp, gear), `cut(id)`, `open(panel)`, `newGame()`.

## Shipping

Push `main`. `.github/workflows/ready.yml` typechecks, tests, builds, writes `config.json` from `ITS_SERVER`, and
force-pushes `site/` to `ready`; the games repo publishes it within 10 minutes (instantly with a `GAMES_DEPLOY_TOKEN`
secret, or run `gh workflow run deploy.yml -R roamingjackmans-pixel/games`). Server changes: edit
`C:\dev\Shoallhell\server\index.js`, run its typecheck and tests, push, `fly deploy`.
