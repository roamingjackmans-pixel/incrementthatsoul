# Decisions

Each one is what was chosen and why. Newest at the bottom.

**D1. Name, id, address.** "Increment That Soul: Together!", game id `its`, folder `C:\dev\IncrementThatSoul`, repo `roamingjackmans-pixel/incrementthatsoul`, live at `/games/incrementthatsoul/`. Dev port 5196, preview 4196, Playwright 5197. The folder never changes once live: saves are tied to it.

**D2. Stack.** Vite + TypeScript, Canvas 2D for the world, DOM for menus, no framework, Vitest, Playwright. All art is drawn in code with a small pixel pen (`src/render/pen.ts`) and cached; nothing is loaded from image files. Music and sound are generated with Web Audio (`src/audio/audio.ts`).

**D3. Look.** Owner picked the sample with small cute pixel people about one tile tall and soft glowing light: 16 px tiles, about 30 tiles across, nearest-neighbour upscale. Night is a half-resolution darkness sheet with pre-baked holes for lights (no `filter`, no `shadowBlur`, no per-frame gradients). The land turns grey and purple as the Hollow creeps in.

**D4. Similar games, borrowed in spirit only.** A survival base-builder (gather, build a home, tougher lands further out, bosses that unlock the next tier), a farming-life look and coziness, an idle clicker's numbers and prestige, a vampire-castle game's night threat and base defence, and the owner's own Dungeon Joe for combat feel (telegraphed enemy attacks, dodge roll, weapon skills). No names, characters, art, music or levels from any of them.

**D5. Online.** Co-op up to 4 through the shared Shoallhell relay, with friends and invites exactly like the owner's other games. Only the host runs the rules; guests send intents, move themselves and report where they are, and mirror a 12 Hz snapshot plus a whole copy once a second. The host's id inside the world is always `me`; guests are keyed by account id so their character waits for them if they drop. Guests' debug intents are dropped.

**D6. Shared vs own.** Souls, materials, buildings and tool tiers belong to the world (shared by the team). Gear, bag, food buffs and bed belong to each player. Achievements and Echoes belong to each player's profile; a guest earns achievements in a friend's world but carries nothing else home.

**D7. Platform and controls.** Desktop. Keyboard + mouse and a full gamepad (owner asked): the right stick aims (aim help toward the nearest enemy when it is at rest, can be turned off), menus are all buttons so the d-pad can walk them, LB/RB switch tabs.

**D8. No away gains.** Owner: "only while open". A hidden tab keeps the world going at idle speed (souls and the hunt), but creatures freeze and the hunt stops just short of 100%, so the King never arrives while you are away. A gap of more than about a minute (the computer slept) is not counted.

**D9. Length and shape.** About 50 hours to win over 6 universes on Normal (owner). The Cursed Soulstone's health starts over in every universe (owner) and is tuned so it only shatters near the end of about the 6th (owner). When it shatters a Clean Stone with endless health stands in its place and keeps giving souls (owner); the King becomes mortal. You can never beat him in the first universe: while the cursed stone stands, he takes no damage.

**D10. The hunt.** A meter fills over 7 / 8 / 8.5 / 9 / 9.5 / 10 hours of play (universes 1–6+). Raids at marks along it, the Hollow creeps inward, and at 100% the King arrives. You leave through a Rift Gate (built; full Echoes), an emergency tear (60%) or by being caught (35%, only when every player present has fallen to him and the stone still stands).

**D11. Three ways to win, three Paths.** Slay him, banish him (light all six shrines, then hold the clean stone through a 3-minute rite), or unmake him with the Soul Cannon (each shot takes 34% of his health). Upgrade Paths are Might, Legion and Craft; each rank of one makes the next rank of the other two 1.7× dearer, so the order you buy in matters a lot, and each Path can carry a win.

**D12. Difficulty.** Ten levels from Cozy to Impossible; each scales enemy health and damage, souls, hunt speed, death loss and Echo gain. A win on a harder difficulty also counts for every easier one (owner).

**D13. Rolled gear.** Every crafted piece rolls a quality (Crude to Ascendant, 8) and each stat inside its range; better qualities add rolled affixes. Crafting luck, Paths, Echoes and upgrades raise the odds and the finest quality possible. Temper (+6% per level to +10), re-roll and salvage at the Soul Anvil. Crafting needs both soul-stuff and world materials (owner).

**D14. Achievements.** 665 (owner asked for 200, then "over 500"). Data-driven conditions over lifetime counters; many timing feats, some nearly impossible for a person (owner). Each one adds a little to souls from the next universe on.

**D15. Tone and cutscenes.** Cute storybook first, darker every land and universe, horror near the end, then relief (owner). 27 short scenes; when the King raises his blade over children, the shot cuts to black before anything lands (owner). Never graphic: the rest is told through what is left behind. Scenes play once per save except arrivals, being caught, fleeing, the shatter and the endings. A solo world pauses while a scene shows; a co-op world does not.

**D16. Fleeing with friends.** When the host leaves a universe, friends in the room come along: their characters are re-added in the new universe and they get a fresh copy of the world.

**D17. Saves.** Device first (`its.profile`, `?slot=N` for a second slot), plain JSON with a version and migrations; a save that fails to load is moved aside, never wiped. Optional cloud sync through a Shoallhell account (`/its/me`, `/its/profile`, gzipped), with a revision check; on a first sync with both sides holding progress, the one with more universes behind it wins, then the newer one. The account never blocks play.

**D18. Not in FlashGames.** Owner: "no need to add to flashgames".

**D19. Template use.** Scaredy Loafs was used only for setup plumbing (accounts client, sync, workflow, Vite config), per the build skill. No gameplay, art or tone came from it.

**D20. Balance as calibrated (bot campaigns, `npm run balance`, about 20 s).** A median of 48 hours to a win-capable state on Normal (range 46–58), every lean within ±13%. The Cursed Soulstone (1e45 health) shatters 4–9 hours into universe 6, never before universe 5. The King can't be beaten in universe 1 (and takes no damage while the stone stands). Path order swings first-universe souls by 1–2 orders of magnitude and time to milestones by 16–45%, but the Echo tree pulls every build to a similar finish, so over a whole campaign order moves the total by about −12% to +2%. Making order matter more across universes would need Path costs that grow per universe; left as is for now. Harder difficulties finish in fewer hours (shorter hunts) but hit far harder.

**D21. Striking.** Each click on the stone is one strike (up to 30 a second count). Holding the button on the stone keeps striking at 4 a second, so clicking fast always pays more; a controller strikes by attacking while facing the stone.
