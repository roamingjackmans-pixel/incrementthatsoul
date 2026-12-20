# Increment That Soul: Together!

A 2D top-down survival base-builder fused with an idle clicker. Strike the Cursed Soulstone at the centre of the world
to free Souls, buy auto-breakers and upgrades, gather, build a home, craft gear whose every stat is rolled, fight through
six ring-shaped lands, and flee across universes from the Hollow King. He cannot be hurt until the stone shatters,
which is tuned to happen around the 6th universe. Up to 4 friends can play together through the shared Shoallhell
account server. Saves live on the device first, with optional cloud sync.

Game id `its`. Live at https://josephjackman.com/games/incrementthatsoul/. The rules and numbers are in
[docs/DESIGN.md](docs/DESIGN.md).

## Run it (PowerShell)

```powershell
npm install; npm run dev          # http://localhost:5196/games/incrementthatsoul/ (starts the Shoallhell server too if C:\dev\Shoallhell exists)
npm run typecheck; npm test       # types and unit tests
npm run test:e2e                  # Playwright (its own Vite on :5197)
npm run balance                   # headless bot campaigns, writes docs/balance/report.md
npm run build; npm run preview    # production build in dist/, preview on :4196
```

Without the Shoallhell server the game still plays offline; only sign-in, cloud saves and co-op are off.

## Controls

| Action | Keyboard + mouse | Gamepad |
|---|---|---|
| Move / aim | WASD or arrows / mouse | Left stick / right stick (aim assist when the right stick is still) |
| Attack (also strikes the stone when you face it) | Hold left click | RT |
| Strike the Soulstone | Click the stone while standing by it | Attack while facing it |
| Weapon skill | F or right click | B |
| Dodge roll | Space | A |
| Sprint | Shift | LT or L3 |
| Interact | E | X |
| Drink a healing draught | Q | Y |
| Shop (upgrades, Paths, Pacts) | U or Tab | D-pad up |
| Craft / Gear / Map / Achievements | C / I / M / J | RB / D-pad left / D-pad down or View / D-pad right |
| Build mode, place, remove mode, cycle piece | B, click, R, mouse wheel | LB, RT, R3 |
| Zoom | + / - | |
| Pause menu | Esc | Start |

In menus a controller uses the D-pad or stick to move, A to choose, B to go back and LB/RB to switch tabs.

## Project layout

- `src/main.ts`, `src/app.ts`: boot, the frame loop, saving, story triggers, the `window.__its` dev handle.
- `src/core/`: the rules, with no screen or network (sim step, economy, crafting, building, mods, prestige, saves, world gen).
- `src/data/`: every tuned number and table (balance, economy, lands, enemies, items, recipes, pieces, achievements, story).
- `src/game/`: controls (`input.ts`) and one game session: solo, host or guest (`session.ts`).
- `src/net/`: Shoallhell accounts API, cloud sync, and the co-op room relay.
- `src/render/`: canvas renderer, sprites and actors.
- `src/ui/`: panels, menus, map, cutscene player and styles.
- `src/audio/`: music and sound.
- `scripts/dev.mjs`: starts Vite and, if present, the Shoallhell server. `tests/`: `unit`, `sim` (balance), `e2e`.

## Dev flags and handle

- `?debug` turns on debug intents for the universe you start or resume.
- `?slot=2` uses a second save slot and a second sign-in on the same browser (good for testing co-op in two tabs).

`window.__its` in the browser console:

- `app`, `run`, `profile`: the live App, the universe in progress, and the save.
- `intent(it)`: send any intent, as a player would (for example `{ t: 'strike' }`).
- `debug(k, n)`: debug intent (also turns debug on for the run). `k` is one of `souls`, `stone`, `mats`, `hunt`,
  `time`, `god`, `tools`, `bosses`, `shrines`, `kill`, `spawn`, `tp`, `gear`.
- `cut(id)`: play a cutscene. `open(panel)`: open a panel. `newGame()`: start a new game.
