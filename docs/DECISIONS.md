# Decisions

Each one is what was chosen and why. Newest at the bottom.

**D1. Name, id, address.** "Increment That Soul: Together!", game id `its`, folder `C:\dev\IncrementThatSoul`, repo `roamingjackmans-pixel/incrementthatsoul`, live at `/games/incrementthatsoul/`. Dev port 5196, preview 4196, Playwright 5197. The folder never changes once live: saves are tied to it.

**D2. Stack.** Vite + TypeScript, Canvas 2D for the world, DOM for menus, no framework, Vitest, Playwright. All art is drawn in code with a small pixel pen (`src/render/pen.ts`) and cached; nothing is loaded from image files. Music and sound are generated with Web Audio (`src/audio/audio.ts`).

**D3. Look.** Owner picked the sample with small cute pixel people about one tile tall and soft glowing light: 16 px tiles, about 30 tiles across, nearest-neighbour upscale. Night is a half-resolution darkness sheet with pre-baked holes for lights (no `filter`, no `shadowBlur`, no per-frame gradients). The land turns grey and purple as the Hollow creeps in.

**D4. Similar games, borrowed in spirit only.** A survival base-builder (gather, build a home, tougher lands further out, bosses that unlock the next tier), a farming-life look and coziness, an idle clicker's numbers and prestige, a vampire-castle game's night threat and base defence, and the owner's own Dungeon Joe for combat feel (telegraphed enemy attacks, dodge roll, weapon skills). No names, characters, art, music or levels from any of them.

**D5. Online.** Co-op up to 4 through the shared Shoallhell relay, with friends and invites exactly like the owner's other games. Only the host runs the rules; guests send intents, move themselves and report where they are, and mirror a 12 Hz snapshot plus a whole copy once a second. The host's id inside the world is always `me`; guests are keyed by account id so their character waits for them if they drop. Guests' debug intents are dropped.

**D6. Shared vs own.** (In a One camp world; Own camps worlds are D23.) Souls, materials, buildings and tool tiers belong to the world (shared by the team). Gear, bag, food buffs and bed belong to each player. Achievements and Echoes belong to each player's profile; a guest earns achievements in a friend's world but carries nothing else home.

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

**D22. Five save files.** Owner: "make it so there can be up to 5 saves. each world it built uniquely". Each save is a whole game of its own (its worlds, Echoes, achievements, wins); settings belong to the device and are shared. Save 1 lives where the single save always did, so old saves simply became save 1. Every save gets a random world key when it is first used, so no two saves (and no two new games) grow the same world; before this, every brand-new save started in the same world. Signed in, all five travel to the account together; an account that still holds a single save gets it as save 1. Erasing one save takes two clicks; "Erase every save on this device" in Settings takes three.

**D23. One camp or own camps, chosen when a world starts.** Owner: "this setting of sharing money or not is not changeable once you start a world. you both get your own crystal and camp next to each other a short walk away and you both have to get your own workbench an everything unless you make a guild and join each other. then you can see each other on the map and can use each others stations". The choice sits on the new-game and next-universe screens and is fixed for that world. Own camps: every player has their own Soulstone in a clearing on a ring 17 tiles from the centre, their own souls, auto-breakers, upgrades, Paths, Pacts, materials and tool tiers; stations work only for whoever built them and their guild; other players show on the map only when they share your guild. The host's camp is the world's own numbers, so Echoes read it unchanged. One Hollow King hunts the whole world; he becomes mortal once any camp's stone shatters, and each online camp gets its own raid.

**D24. The world gets harder with every player.** Owner: "the world needs to get harder whenever another player joins. 4 people on impossible should still be pretty much impossible". Enemy health, damage, crowd and raid sizes and hunt speed each grow by 1 + k × (players − 1) (`B.party`); living enemies follow at once when someone joins or leaves. A bot combat check in `npm run balance` shows one player on Normal beating each of the first three bosses and four players on Impossible losing to all of them.

**D25. Recipes and building pieces stay hidden until you have held every material they need.** Owner: "you cannot see craftable items until you have held all of the required pieces to make it" and "same thing for crafting and building". Held once is enough (not the whole amount); souls don't count. The craft window and build bar say how many are still hidden.

**D26. What you pick up shows in the top-left corner,** one row per material that adds up while it keeps coming and fades after a few seconds. Owner: "make it tell you what you get [when you] mine any resources in the top corner".

**D27. Story scenes pause co-op worlds for everyone** until every player has finished or skipped theirs; the others see who they are waiting for and stand still. A player who leaves, goes silent for 3 seconds, or watches for over 150 seconds stops holding the world up. Owner: "when a cutscene is open, all players should have their game paused until everyone is out of the cutscene".

**D28. Travelling by Waystone shows only where you can go.** Using a Waystone opens "Travel by Waystone": the other Waystones you may use and a dot for where you are, nothing else; M still opens the full map. Owner: "when using a waystone only show the other places you can travel. not all the markers".

**D29. Each station shows only what it makes.** The craft window opens for the station you are at (the one you pressed E on, else the nearest you may use within 5 tiles): the Workbench crafts, the Forge smelts, the Alchemy Pot brews, the Soul Anvil makes relics; away from stations only a few hand-made things show. Owner: "if i was at the alchemy pot, i would only see the potions, not any smelting or crafting."

**D30. Eight hand slots; only what is in your hand counts.** Weapons, the axe and the pickaxe sit on a hand bar of eight slots (keys 1–8, the mouse wheel, or the d-pad left and right). Trees want the axe in hand and ore wants the pickaxe; a weapon's stats and skill count only while you hold it. Feats moved off the d-pad to the pause menu, and d-pad down now opens Gear. Owner: "without switching to them, you do not get their buffs".

**D31. A backpack, and chests to keep the rest.** Everything you pick up goes in a 24-slot backpack (gear one slot each, materials one slot per stack). When it is full you can't gather. Storage chests (an Oak Chest of 40 slots up to a Hollow Chest of 250) hold the rest, and crafting or building within 6 tiles can use what is in them. The first treasure chest of each land always adds 4 backpack slots. Older saves' materials were moved into a chest by the stone, so nothing was lost. Owner: "Carry and store", "Both kinds", "Can't gather".

**D32. Omen Stones show each land's boss.** Two in every land; touching one marks that land's boss lair on your map (and your guild's). Owner: "a couple places on each map that adds the zone boss to your M button map".

**D33. Closed rooms stay clear.** Nothing grows or spawns inside a fully walled room, and enemies are pushed out of one. Owner: "trees, rocks and enemies should all not spawn or be able to get inside a fully enclosed room".

**D34. Prices are something you work for.** Materials cost three times what they did. Gear, tools and buildings cost the larger of twice their old price and minutes of your recent income: 4 minutes for your current land, 20 for the next, 60 for two ahead, three times more for each land after that. Soulstone upgrades, breakers and Pacts are left alone. Owner: "it should be like minutes of time at least when i am not even in that zone yet".

**D35. One price ladder for all Paths.** Every Path rank costs the next step of one shared ladder (each 10 times the last), so a fourth rank anywhere costs the same whichever Path it is in. Owner: "path of the might would cost tier 4 level cost for just the first rank".

**D36. Levels.** Every piece of gear, every player and every enemy has a level, about ten per land. Your level is the average of what is in your hand and your helm, chest and legs. Each level you stand below an enemy costs you: at 5 below you deal a tenth of your damage and take two and a half times as much. Each enemy's level shows by its health bar: yellow when it is 3–4 above you, red at 5 or more. Bosses show theirs on the bar at the top of the screen, which moved up there so it no longer covers tips. Owner: "if you are more than 5 levels below the enemy you will deal almost no damage and take way more".

**D37. Bosses drop the cores the next land needs.** Each boss gives every player nearby 3–5 of its core. Gear of the next tier, better tools and the Alchemy Pot need them. Owner: "have the boss drop materials that are needed to really enter the next zone".

**D38. Mini-boss dens, and summoning the boss.** Every land has three or four dens, each guarded by a mini-boss that comes back a day after it falls. Its sigil goes to everyone nearby. A land's boss now sleeps until you offer 3 of its sigils at the lair's altar. Dens show on the map (orange) once seen. Owner: "you have to beat a few of them to get the materials needed to summon the main boss of the area like in Valheim".

**D39. A slower start.** The Workbench comes in a few minutes, the Forge about 20–25 minutes later (it needs a Briar Heart from a den), and the Alchemy Pot about 45 minutes in (it needs the first boss's core). docs/balance/stations.md tracks this. Owner: "after i get the workbench, it should be a bit before the forge, then a bit before the alchemy lab".

**D40. One job per station.** The Workbench makes all gear and tools, the Forge only smelts, the Alchemy Pot only brews, and the Soul Anvil makes relics and tempers. Owner: "if i was at the alchemy pot, i would only see the potions, not any smelting or crafting."

**D41. The villain is Mister Hush.** The Hollow King (borrowed from the Dungeon Joe world, and already in several other games) is replaced by a villain no other game uses. Mister Hush is very tall and thin, in a long grey nightgown and a floppy nightcap with a bell that never rings. He has a smooth white face with no mouth and two small red eyes, holds one long finger to where his lips should be, and carries a long blade. As he nears, a world goes quiet. The purple ring is now "the Hush", and the last land, once his kingdom, is Hushwold. His story is unchanged: a king whose daughter died of a fever, a bargain with the stone, and a tired man under the mask at the end. Only the words players read changed; ids inside the game (enemy `king`, biome `hollow`, achievement ids) stay as they were, so saves and achievements carry over. Owner: "change the villain from the hollow king. it should be something that you have not used before".
