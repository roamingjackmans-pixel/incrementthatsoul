# Increment That Soul: Together! Design (as built)

The rules and numbers as the code has them. Tuned numbers live in `src/data/balance.ts`; tables in `src/data/*.ts`;
the rules step is `src/core/sim.ts`. "Normal" means difficulty 4. A "tile" is one world square.

## Core loop

1. Strike the Cursed Soulstone at the world centre for Souls.
2. Spend Souls on auto-breakers, upgrades, Paths and Pacts.
3. Go out into the lands: gather wood, stone, ore and herbs, kill enemies, open chests, beat bosses.
4. Build a home around the stone, craft gear at stations, temper and reroll it.
5. Mister Hush's hunt fills over hours. Raids hit your home. When it fills, he arrives.
6. Flee to the next universe for Echoes, which buy permanent upgrades. Everything else in the universe stays behind.
7. Around the 6th universe the stone finally shatters. Mister Hush becomes mortal and can be beaten three ways.

The world is 2048 x 2048 tiles. Day and night run on a 12-minute cycle; night is 62% to 96% of the day.

## The Soulstone

- **Health:** 4e33 Souls, the same in every universe (each new universe has a fresh stone). Strikes and auto-breaker
  Souls wear it down; Souls from kills (except under Blood Tithe) and chests do not. The crack meter is logarithmic: each crack is ten times harder.
  It is tuned to fall around the 6th universe.
- **Striking:** stand within 3.4 tiles. At most 30 strikes a second count. Swinging a weapon at the stone also strikes it.
- **Strike power** = (1 + weapon damage x 0.35) x strike multipliers x (1 + gear "Soulstone strike" %) x all-Souls
  multipliers, plus a share of auto-breaker income from the later Strike upgrades.
- **Auto-breakers:** 12 kinds. Each one bought costs 1.15x the last. Gear "Auto-breakers" % uses the best bonus among
  players who are online.

| Auto-breaker | Cost | Souls/s |
|---|---|---|
| Chisel Sprite | 15 | 0.2 |
| Pickaxe Imp | 120 | 1.2 |
| Bound Miner | 1,400 | 9 |
| Echo Hammer | 16,000 | 55 |
| Soul Siphon | 220,000 | 320 |
| Curse Drill | 3.5e6 | 2,200 |
| Wailing Engine | 6e7 | 17,000 |
| Rift Borer | 1.2e9 | 140,000 |
| Star Maul | 3e10 | 1.3e6 |
| Still Mirror | 9e11 | 1.4e7 |
| Universe Lathe | 3.5e13 | 1.6e8 |
| Paradox Forge | 1.6e15 | 2e9 |

- **After it shatters:** the stone becomes clean. All Souls x3 (x4 more per level of the Clean Hands Echo), the
  universe's Echoes x1.5, and the hunt jumps to full: Mister Hush arrives at once, and now he can be hurt.

Other all-Souls multipliers: x1.5 per boss beaten this universe, x1.25 per lit shrine, +2% per freed villager,
+1% per guided spirit, +2% per Comfort point, +0.4% per achievement held, and the difficulty's Souls value.

## Upgrades, Paths, Pacts

**Upgrades** (159, bought once each per universe):

| Group | Count | Effect | Unlock |
|---|---|---|---|
| Auto-breakers | 12 x 9 | That kind x2 | Own 1, 10, 25, 50, 100, 150, 200, 250, 300 |
| Strikes | 4 | Strikes x2 | Souls earned |
| Strikes | 8 | Each strike also gives 1% of auto-breaker Souls/s | Souls earned |
| Memory | 9 | Achievement bonus +50% | 10 to 480 achievements |
| Chorus | 10 | Paired kinds boost each other (+2% / +0.5% per unit of the other) | Own 15 of the second kind |
| Body | 5 | Kill Souls +10% | Ranked |
| Body | 4 | Gathering x1.5 | Ranked |
| Body | 4 | Health x1.25 | Ranked |
| Body | 3 | Healing draughts x1.5 and ready sooner | Ranked |
| Hunt | 4 | Mister Hush takes 10% longer | Ranked |

**Paths** (12 ranks each). All three share one price ladder: the n-th rank you own, in whichever Path, costs
400 x 10^(n-1). Three ranks of the Legion make a first rank of Might cost what a fourth rank would, so a second Path
is a real choice.

| Path | Each rank | Extra |
|---|---|---|
| Might | Damage x1.32, health x1.18, kill Souls x1.05 | |
| Legion | Auto-breakers x1.65 | Ranks 3, 6, 9, 12: +1 free strike a second while you stand at the stone |
| Craft | +7 crafting luck, gear Souls cost x0.94, gathering x1.12 | Ranks 3, 6, 9: gear can be one quality finer |

**Pacts:** at 1e5, 1e8, 1e12 and 1e16 Souls earned you swear one of three. They last until the next universe.

| Pact | Options |
|---|---|
| First (1e5) | Blood Tithe (kills x3, and their Souls crack the stone; auto x0.75) / Idle Hands (auto x2, every strike x0.5) / Hungry Forge (+15 luck, gear cost x1.5) |
| Second (1e8) | Berserker's Oath (damage x1.6, health x0.8) / Soul Engine (auto x2, hunt 15% faster) / Patient Hands (gather x2, +10 luck, damage x0.85) |
| Third (1e12) | The Reaper (kills x2, strikes x3, auto x0.6) / Foundry of Echoes (auto x3, damage x0.7) / Master's Mark (+30 luck, all Souls x0.8) |
| Last (1e16) | Godslayer (damage x2, Souls x0.7) / Tide of Souls (Souls x2.5, health x0.6) / Perfect Craft (+1 quality cap, gear cost x2) |

## The hunt and Mister Hush

- **Hours until he arrives** (Normal): 7, 8, 8.5, 9, 9.5, then 10 for universe 6 and after. Divided by the
  difficulty's hunt value; lengthened by Hunt upgrades (x1.1 each) and Quiet Steps (x1.12 per level); Soul Engine makes it x0.85.
- **Raids:** 8, at 12%, 25%, 38%, 50%, 62%, 74%, 86% and 95% of the hunt. Raid *i* (0 to 7) sends 4 + 2*i* hunters
  from 27-32 tiles out, led by a Cursed elite. They come from deeper lands as raids go on (raids 6-8 use the Hush's
  creatures, and from raid 7 every third is a Shushling). Raiders chase players anywhere, or head for the stone,
  and break built pieces in their way.
- **Blight:** the Hush creeps inward. Its inner edge moves from 850 tiles at hunt 0 to 60 tiles at hunt 1. Wild
  spawns in blighted ground use the Hush's creatures at +1.2 levels.
- **Villages** (2 in the Meadow, 1 in each other land) turn as the hunt passes 15%, 26%, 37% ... 81%. Their people
  become Taken Villagers; beating one frees them (+2% Souls each).
- **Arrival:** at 100% (or the moment the stone shatters). He spawns near the stone and teleports near a player if
  everyone is over 42 tiles away (at most every 14 s). He has 4.5e9 health and hits for 5,200, both times the difficulty.
  While the stone stands he takes no damage and heals 4% a second.
- **Caught:** if Mister Hush kills the last player standing while the stone still stands, you are caught: the universe
  ends and you flee with 35% of its Echoes.

## Fleeing and Echoes

Echoes = floor(6 x (Souls earned / 1e7)^0.31 x (1 + 0.15 x bosses beaten) x difficulty Echo value x Echo Chamber x
how x 1.5 if the stone is clean). Nothing below 1e7 Souls earned.

| How | x | When |
|---|---|---|
| Rift Gate | 1 | Build one (needs Mother Weaver beaten, 2e6 Souls); only the host can use it |
| Tear a way out | 0.6 | From the pause menu once Mister Hush has arrived |
| Caught | 0.35 | As above |
| After a win | 3 | From the pause menu |

Echoes buy levels in a tree that lasts forever. Level cost = ceil(cost x grow^level). Taking every Echo back is free.
Some nodes need universes behind you.

| Echo | Per level | Max | Needs |
|---|---|---|---|
| Soul Memory | All Souls x2 | 30 | |
| They Remember You | Auto-breakers x2 | 25 | Soul Memory |
| Old Strength | Damage +60%, health +40% | 25 | Soul Memory |
| Scarred Knuckles | Strikes x3 | 20 | Soul Memory |
| Deep Pockets | Start with 500 Souls, x60 per level | 12 | They Remember You |
| Waiting Crew | Start with +5 of each of the first 4 auto-breakers | 10 | They Remember You |
| Second Self | +2 free strikes a second at the stone | 10 | Scarred Knuckles |
| Long Harvest | Kill Souls +5% | 20 | Old Strength |
| Swift Hands | Gathering +60% | 8 | Old Strength |
| Tool Memory | Start with axe and pickaxe one tier better | 5 | Swift Hands |
| Fortune's Favourite | +10 crafting luck | 10 | Long Harvest |
| Heirlooms | Carry one more worn piece (weapon first) | 4 | Fortune's Favourite |
| Ascendant Forge | +1 quality cap | 2 | Fortune's Favourite, 2 universes |
| Quiet Steps | Mister Hush takes 12% longer | 6 | Waiting Crew |
| Kindred Spirits | Achievement bonus +50% | 8 | Waiting Crew |
| Echo Chamber | Echoes +30% | 12 | Second Self |
| Haggler Beyond | Auto-breakers and upgrades 6% cheaper | 8 | Kindred Spirits |
| Smith's Thrift | Crafting 10% fewer Souls | 6 | Echo Chamber |
| A Home Remembered | Comfort +50% | 6 | Quiet Steps |
| Fleet of Foot | Run +5%, stamina regen +15% | 5 | Tool Memory |
| Well-worn Paths | Path ranks 15% cheaper | 8 | Haggler Beyond, 1 universe |
| Clean Hands | Everything from a clean stone x4 | 10 | Smith's Thrift, 5 universes |

## Three ways to win

All three need the stone clean (shattered) and Mister Hush present.

- **Slay:** kill Mister Hush in a fight.
- **Banish ritual:** light all six shrines, then press interact within 6 tiles of the stone with nothing else to use.
  The rite takes 180 s. Someone must stay within 12 tiles of the stone the whole time or it starts again. Mister Hush moves
  25% faster during it.
- **Soul Cannon:** build it (needs The Cradle beaten, 40 Emberite Bars, 40 Moonsilver Bars, 60 Soul Shards, 1e20 Souls;
  one per world). Feed it Souls until it holds max(1e18, 2% of the stone's health) = 8e31. Each full charge hits the
  Mister Hush for 34% of his health. A kill after any cannon shot counts as this win ("unmake").

A win is recorded per kind at the difficulty played, and counts for every easier one. Then you may leave for a new
universe with 3x Echoes.

## Difficulty

Chosen when a new universe starts. Health, damage and hunt multiply enemies and Mister Hush; Souls multiplies all Souls;
loss is the share of carried Souls lost on death; Echo multiplies Echoes.

| # | Name | Health | Damage | Souls | Hunt speed | Death loss | Echoes |
|---|---|---|---|---|---|---|---|
| 0 | Cozy | 0.45 | 0.35 | 1.6 | 0.6 | 0% | 0.7 |
| 1 | Gentle | 0.6 | 0.5 | 1.4 | 0.72 | 0% | 0.8 |
| 2 | Easy | 0.78 | 0.7 | 1.2 | 0.85 | 5% | 0.9 |
| 3 | Steady | 0.9 | 0.88 | 1.1 | 0.95 | 8% | 0.95 |
| 4 | Normal | 1 | 1 | 1 | 1 | 10% | 1 |
| 5 | Tough | 1.3 | 1.25 | 0.95 | 1.1 | 15% | 1.15 |
| 6 | Hard | 1.7 | 1.55 | 0.9 | 1.2 | 20% | 1.3 |
| 7 | Brutal | 2.3 | 2 | 0.85 | 1.35 | 30% | 1.5 |
| 8 | Nightmare | 3.2 | 2.6 | 0.8 | 1.5 | 40% | 1.8 |
| 9 | Impossible | 5 | 3.6 | 0.7 | 1.8 | 60% | 2.5 |

## Lands, enemies and bosses

Six rings around the stone, outer edges at 150, 320, 500, 680, 850 and 1000 tiles. No wild spawns within 26 tiles of
the stone. Each land has a boss lair, a shrine and villages; random camps (chest), ruins (chest, note), graves (a spirit
to guide home, ghosts at night), groves (herbs) and ore veins fill the rest.

**Trees:** 70% of the spots the forests would fill grow a tree (the rest are open ground), except within 60 tiles of
a boss lair, whose woods are as thick as ever (the lair fights are tuned around them).

**The map (M) and the corner map** are dark wherever you have never been, and clear in a circle of 22 tiles around you
as you walk. Each player has their own fog for each world, kept in their save (and their account): a friend joining
your world starts with theirs. A world played before the fog starts clear around its Soulstones, the places already
found and your bed. Markers for things you know (found places, lairs an Omen Stone showed, Waystones, friends, Mister
Hush) show through it. The big map zooms (mouse wheel at the pointer, + and − keys or buttons, a two-finger pinch) from
the whole world down to 96 tiles across, and drags to look around; from 600 tiles across in, it shows the real tiles
and what people built, as the corner map does. "On me" and "Whole map" buttons jump back.

**Omen Stones:** two in every land, on dry open ground away from its lair. Touching one marks that land's boss lair on
your map (M). In a shared-camp world it is marked for everyone; in an own-camps world for you and your guild.

| Land | Enemies (night only in italics) | Boss | Trophy |
|---|---|---|---|
| Gladmere Meadow | Dew Slime, Thistle Boar, Spitting Sprout, Graveyard Crow, *Lost Wisp* | Old Bramblehide | Bramble Crown |
| Whisperwood | Whisper Wolf, Hush Spider, Rootbound, Hollow-eyed Woodsman, *Whispering Shade* | Mother Weaver | Weaver's Eye |
| Sorrowmire | Sorrow Ooze, The Drowned, Mire Leech, Bell Witch, *Bog Wraith* | The Bellkeeper | Drowned Bell |
| Frostreach | Rime Wolf, Glacier Warden, Snow Imp, Hungry Yeti, *Wendling* | The Hoarfather | Frozen Heart |
| Cinderlands | Ember Hound, Ash Shambler, Magma Slime, Cinder Acolyte, *Char Wraith* | The Cinder Matron | Ember Brand |
| Hushwold | Thrall Knight, Mourner, Stitcher, Hushed Husk, Dread Hound | The Cradle | Cradle Key |

- **Strength** (inside the rules) = land tier (0-5), +1.2 in blight, +0.6 per universe after the first.
- **Health** 11.3 x 2.75^strength, **damage** 3 x 2.2^strength, **Souls** 4 x 34^strength, each times the enemy's own
  factor and the difficulty. Bosses: health x22, damage x1.6, Souls x600. Mini-bosses: health x14, damage x1.5,
  Souls x12. A lit shrine makes its land's creatures 20% weaker. (A land's creatures are fought with that land's gear,
  the gear made with the last boss's core.)
- **Souls from a kill** (`killReward`, B.kill): about 5 seconds of what the killer earns at the stone, that is (their
  auto-breakers' Souls a second + 2 strikes a second) x 5, not counting Pacts that speed up or slow down auto-breakers
  or strikes. Times the kind's worth (its Souls factor, 1-2.5; a mini-boss 12, a boss 60), an elite's Souls factor,
  x1.06 for each level it stands above you (x0.94 below; between x0.05 and x1.5), and kill bonuses. At 100 a second a
  Dew Slime gives about 500, at 1000 about 5000. Never less than the flat Souls above (the first minutes, before any
  income).

**Mini-bosses and summoning.** Each land has a mini-boss kind (Briar Sow, Gloom Stag, Mire Hag, Rimehorn, Slag Wyrm,
Shroud Knight) living at four dens (`O.den`, placed by seed on dry ground away from the lair, the camps and
other places). It is home when you come near, and comes back one day (12 minutes) after it falls. Each one that falls
gives every player within 24 tiles its land's sigil (Briar Heart, Gloom Antler, Hag's Lantern, Rime Horn, Slag Fang,
Shroud Seal), never lost to a full backpack. A land's boss sleeps until 3 sigils are offered at its lair's altar
("Summon <boss> (3 <sigil>)") the first time. After that the altar wakes it free, once a day (720 s, a den's
mini-boss's wait) has passed since it last fell ("<boss> returns in N min", then "Summon <boss> (free)"). A boss
beaten in a save from before this counts as woken. Each time it falls, every player within 24 tiles
gets 3-5 of its core (Bramble Heartwood, Queen Silk, Bell Bronze, Hoarfrost Core, Matron Cinder, Cradle Ash).

**Levels** (`B.level`, src/core/level.ts). About ten a land:

| | Level |
|---|---|
| A piece of gear of tier t | 10t + 3 + quality step (Crude 0 .. Ascendant 7) + half its temper |
| A tool of tier k | 10(k-1) + 4 |
| You | the average of what is in hand and your helm, chest and legs (an empty slot counts 0) |
| A land's creatures | 10 x land + 1-5 by how tough the kind is; elites +2; blight counts 1.2 lands further |
| Its mini-boss / its boss | 10 x land + 6 / + 7 |
| Mister Hush | 68 |

The universe does not raise levels (it raises strength). Levels under an enemy (0 / 1 / 2 / 3 / 4 / 5): you deal x1 /
x1 / x0.9 / x0.7 / x0.45 / x0.1 and take x1 / x1 / x1.1 / x1.3 / x1.7 / x2.5, and each further level x0.6 dealt and
x1.2 taken. Each level above it (up to 5): +3% dealt, -3% taken. Each player in co-op has their own level. An enemy's
level shows yellow when it is 3-4 above you, red at 5 or more.
- **Elites** (7%): Hulking (health x3), Frenzied (x1.45 speed), Cursed (damage x1.7, Souls x6).
- **Numbers:** per player, 5 nearby by day and 9 by night, raised by up to 50% as the hunt fills. Spawned 15-22 tiles
  away; despawned past 44.
- **Attacks** are telegraphed, big, and made to be rolled through, not walked out of (`B.atk`, src/data/enemies.ts):
  - **Aimed attacks follow you.** A red shape on the ground tracks where you are heading (0.25 s ahead, at your pace)
    and only holds still for the last 0.42 s, when it turns solid with a white edge. Seeing that and reacting leaves
    about 0.17 s: too little to walk or sprint out in any direction, enough to roll (0.42 s invulnerable).
  - **Kinds:** pounce (a small creature leaps up to 3.5 tiles onto its aim and bites all round it), slam (a circle on
    its aim), leap (jumps there and slams), sweep (a wide wedge, the attacker lunging toward its aim first), line (long
    lanes: a fan, or a star all the way round), charge (a lane it runs down, turning after you as it goes and stopping
    once past you: roll through it), rain (blasts falling one after another on and around where you are heading),
    wave (a shockwave ring spreading out that you cannot outrun for long: roll through it), shot (aimed where you will
    be by the time it arrives), nova (rings of shots; in a combo each ring turns half a gap, closing them), summon.
  - **Combos:** many attacks go two or three times in a row, aiming afresh each time.
  - **One volley hurts once:** a fan of shots, a ring, or a fall of blasts hits each player at most once.
  - The big ones (pounce, slam, leap, sweep, line, charge, rain, wave) hit x1.35; shots and rings do not.
  - Bosses add attacks at health thresholds. Every warning lasts at least 0.35 s (tests/unit/telegraph.test.ts), and
    tests/unit/dodge.test.ts checks every aimed attack of every creature: it lands on someone standing still, nobody
    can walk out of it once its aim holds, and a roll then always gets clear.
- **A beaten boss** stays beaten for the universe: x1.5 Souls, its trophy, and a rolled piece of gear one tier up
  (at least Fine, +30 luck), but never more than 2 levels above the player who killed it (a lower tier first, then a
  lower quality). It also unlocks recipes and pieces (smelting the next ore, relics, Soul Anvil, Rift Gate,
  Soul Cannon). Its core is what the next land's gear, tools and the Alchemy Pot need. A boss that loses you heals fully.

## Gathering and tools

Attacks gather: a swing hits up to 2 trees, rocks or bushes in reach; an arrow or bolt hits the first tree, rock or ore.
Tools count only in hand (the hand bar, below): with no axe in hand you chop as with bare hands (tier-0 trees,
slowly), and ore needs the pickaxe in hand. What you gather goes into your backpack; with no room for it, nothing is
picked up and a toast says so.

| Node | Needs | Health | Gives |
|---|---|---|---|
| Tree | Axe tier >= land tier | 5 x 2.4^tier | 3-5 wood of that land |
| Rock | Nothing | 6 x 2.4^tier | 3-5 stone, 4% a Soul Shard |
| Ore | Pickaxe tier >= land tier + 1 | 9 x 2.4^tier | 2-4 ore, 30% stone, 8% a shard |
| Bush | Nothing | One hit | 1-2 herbs, 30% a hide-type drop |

Tool power per hit is 1.2 x 2.4^tier (a Battleaxe in hand chops 1.5x). Yields are multiplied by gathering. Nodes regrow
after 10 minutes, except under a floor or a piece, or inside a room: there they never grow back. Tools: Flint (by hand:
wood and stone), then Copper, Iron, Moonsilver, Frostite, Emberite at the Workbench (6 bars and 6 wood of the tier
below, a core of the boss before that, plus Souls). Each axe and pickaxe is an item of its own: whoever makes it keeps it,
anyone can make as many as they like (a partner's axe never stops you making yours), and it can be taken off the hand bar
into the backpack, kept in a chest, or salvaged on its own (its tier in Soul Shards and a quarter of its Souls; never by
the bulk "Salvage" buttons). Tools have no quality or rolls and can't be tempered. The camp still remembers the best tier
anyone has made (achievements, hints). Planters grow their land's herb: one per 75 s, up to 8.

## Crafting and rolled gear

Stations must be within 5 tiles, and each does one job: the Workbench makes every weapon, armour, trinket and tool;
the Forge only smelts (3 ore into a bar); the Alchemy Pot only brews (draughts, stews, elixirs); the Soul Anvil
tempers, re-rolls and makes relics and Soul Ingots. Smelting a land's ore needs the previous land's boss beaten. Gear
of tier t (from Copper on) also needs cores of the boss of land t-1, so a land's gear waits on the boss before it:
weapons and the cuirass 6, other trinkets 3, and each armour piece (shield, lantern, helm, cuirass, greaves) just 1
(`Recipe.exact`: taken as listed, not times the material multiplier).

**The opening** (V Rising style): the Workbench is 10 wood; the Forge needs ore (a pickaxe) and a Briar Heart from the
meadow's mini-boss; the Alchemy Pot needs Copper bars, herbs, hides and Bramble Heartwood (the meadow's boss).
Flint gear takes 30% fewer creature drops than the rule. By the timeline in tests/sim/stations.ts
(docs/balance/stations.md) a first universe builds them at about 0.5 / 23 / 47 minutes, and a later one with some of
the Echo tree at about 0.1 / 18 / 39.

- **Slots:** weapon, off-hand, helm, chest, legs, trinket, charm. Per tier: 7 weapons, Shield, Lantern, Helm,
  Cuirass, Greaves, Ring, Soul Charm.
- **Tiers:** Flint, Copper, Iron, Moonsilver, Frostite, Emberite, Voidsteel, Soulforged. Power 2.3^tier
  (1, 2.3, 5.3, 12.2, 28, 64, 148, 340). Listed Souls 40 x 42^tier (40 up to 9.2e12).

| Quality | Stats x | Affixes | Weight at luck 0 |
|---|---|---|---|
| Crude | 0.8 | 0 | 30 |
| Common | 1 | 0 | 42 |
| Fine | 1.16 | 1 | 18 |
| Superior | 1.34 | 1 | 7 |
| Epic | 1.56 | 2 | 2.2 |
| Legendary | 1.85 | 3 | 0.6 |
| Mythic | 2.3 | 4 | 0.15 |
| Ascendant | 3 | 5 | 0.03 |

- **Luck** multiplies the weight of quality *q* by (1 + 0.012 x luck)^*q*. The quality cap starts at Superior and is
  raised by Craft ranks, Perfect Craft and Ascendant Forge.
- **Each base stat** rolls 0.85-1.15. **Affixes** (17 kinds: crit, crit damage, attack speed, move speed, life steal,
  health, armour, damage, regen, stamina, thorns, strike, auto-breakers, luck, kill Souls, gathering, cooldown) are
  drawn without repeats; armour pieces never roll an affix for a stat they already have. Rolls come from the universe's
  seeded stream, so a reload gives the same next roll.
- **Temper** (Soul Anvil): up to +10, each +6% to every stat. Costs 0.3 of crafting the piece x 1.7^level, and
  3 x (2 + 2 x level + tier) shards.
- **Reroll** (Soul Anvil): new quality, stats and affixes; keeps base and temper. Half of crafting the piece, and
  3 x (3 + 2 x tier) shards.
- **Salvage:** gives 1 + tier/2 + quality + temper shards and some Souls. Locked items are skipped; salvage-all works up to a chosen quality.

### Prices (`B.cost`, src/core/price.ts)

Everything outside the Soulstone shop and the Echo tree (recipes, building, the anvil, lighting a spirit home) costs
x3 the listed materials, and in Souls the larger of x2 the listed price and some minutes of your camp's income (its
auto-breakers' Souls a second, smoothed over about a minute so shown prices drift instead of jumping):

| The thing's land, against the lands you have opened | Minutes of income (gear) |
|---|---|
| An older land | 1 |
| The newest land you have opened | 4 |
| The next | 20 |
| Two ahead | 60 |
| Each land further | x3 |

A tool's land is the one its materials come from (an Iron axe: Whisperwood's). Shares of the gear minutes: armour and
trinkets 0.7, tools 0.8, relics 1, smelting 0.05, draughts 0.03, food 0.01. Building: stations, the Waystone and the
Ward Totem 0.5, storage chests 0.4, the Rift Gate and Soul Cannon 1, other useful pieces 0.05, cosy pieces 0.02, walls,
doors and floors nothing (only their listed price). A crafting discount (Path of Craft, the Echo tree) comes off the
listed price, never the minutes. Taking a piece down gives back its materials and its listed Souls only.

**Levelling off.** Everything of your own land and older ones (gear, tools, buildings, the anvil) starts at those
minutes of income but bends over toward a cap and never passes it: cap = the larger of 20,000 Souls × 34^land and 10
minutes of the income the land opened at, × their share (a Workbench, Stations 0.5: 10,000; a land reached at 60K a
second prices its armour, 0.7, toward 25M). Each land's opening income is kept per camp (run.flags `open_<owner>_<land>`).
Price = cap × (1 − e^(−minutes-price / cap)): it climbs fast, then creeps toward the cap without passing it. Only things
of lands ahead keep their full minutes. Smelting levels off at 10 × that cap instead of its 0.05 share (Copper bars
toward 200,000 Souls each).

**Co-op share.** In a shared camp (one purse) gear and tools cost the purse ½, ⅓ or ¼ of their Souls with 2, 3 or 4
players online (`B.cost.share`): each player needs their own. Materials are not shared out. Own-camps worlds pay full
price from each camp's own purse.

## The hand bar and the backpack

- **Hand bar:** 8 slots, keys 1-8 (and the pad) switch between them. A slot holds a weapon, an axe or a pickaxe.
  Only what is in hand counts: its weapon stats, or its tool tier for gathering. An empty hand fights with fists.
  Armour, the off-hand, trinket and charm are always worn. A new tool or weapon goes to the first free slot, else the
  backpack. The camera leans 0.36 of a tile toward where you aim (0.27 up and down).
- **Backpack:** 24 slots. A piece of gear takes one; a material takes one per stack (wood, stone, ore 50; bars, drops 30;
  herbs 40; shards 99; draughts, food, elixirs 10; relics 5; trophies 1). What is on the hand bar or worn takes none.
  Materials are each player's own. Gathering, drops, treasure, planter harvests and crafting all need room.
- **Pickup list** (top left): each pickup shows as "+n Name" and adds up while it keeps coming; Souls from kills show
  there too, for the killer (or everyone, when nobody in particular made the kill).
- **Storage chests:** six, one per land (Oak, Whisperwood, Mire, Frost, Ember, Hushwold), holding 40, 60, 90, 130, 180 and
  250 slots. Put in and take out by the stack or the piece. **Stack** puts in only what the chest already holds
  (materials it has a stack of, unlocked gear of a kind already in it). Crafting and building draw on the backpack first, then on
  every chest you may use within 6 tiles. A chest with things in it can't be taken down, and enemies batter it but
  never break it open. In an own-camps world a chest is its builder's and their guild's.
- **Treasure chests** in the lands: the first you open in each land always makes your backpack 4 slots bigger; later
  ones do one time in five. A treasure chest whose loot will not fit stays shut.
- **Older saves:** the old shared materials go into a storage chest by that camp's Soulstone with no slot limit; each
  player's old weapon goes onto the hand bar with their tools.

## Building

Place within 9 tiles of yourself, not within 3.2 tiles of the stone. One floor and one object per tile; objects on
water need a floor first. Removing a piece puts its materials in your backpack and gives back its listed Souls.
Damaged pieces are repaired with interact. Walls and floors (not other pieces) keep going down while the place button is
held: sweep across tiles and each one you pass over gets one (tiles where it can't go are skipped quietly). A Door costs
12 wood.

| Category | Pieces |
|---|---|
| Floors | Plank Floor, Flagstones, Gravel Path, Moonsilver Tiles |
| Walls | Timber (250), Stone (900), Iron (4,000), Voidsteel (60,000) walls; Door, Iron Gate (enemies can't pass); Fence. Walls join their neighbours (walls, doors and gates): a run east-west shows its face, a run north-south its top as a narrow strip, and corners, T joins and crossings each have a post of their own; a door in a north-south wall is drawn side-on |
| Stations | Workbench, Forge, Alchemy Pot, Map Table (Whisperwood wood and creature drops), Soul Anvil (needs Old Bramblehide) |
| Useful | Campfire, Torch, Soul Lamp, Bed, six storage chests, Waystone, Ward Totem, Planter, Rift Gate, Soul Cannon |
| Cosy | Table, Chair, Hide Rug, Banner, Bookshelf, Flower Pot, Well, Soul Statue, Toy Box, Trophy Stand, Scarecrow, Mirror, Quiet Bell |

- **Floors** make you walk 12% faster.
- **Comfort:** each *different* cosy piece (stations, campfire, lamp, bed, chest, Moonsilver Tiles and all Cosy pieces)
  within 14 tiles of the stone is 1 point, up to 24. Each point is +2% Souls.
- **Rooms and roofs:** floor (not Gravel Path) fully ringed by walls and doors becomes a room with a roof (a bed, chest
  or other piece standing on bare ground inside counts as floor). While you are indoors (in a room, in a doorway, or on
  any built floor), every roof comes off (all of the house you are in, and every other building), so you see
  into every room. Nothing
  grows in a room, no enemy is ever born or lands in one (spawns, raids, helpers and Mister Hush's blink go to the nearest
  spot outside), and an enemy that ends up inside (walls built around it) is put outside at once.
- **Beds:** using one makes it your respawn point. At night, if every online player is by a bed and no raiders are
  alive, everyone sleeps to morning. The night slept through passes for everything that waits (`passTime`): each
  camp's auto-breakers free that many seconds of souls (wearing the stone; shown in each sleeper's pickup list), skill
  and potion cooldowns run down, harvested trees and rocks regrow, planters grow, mini-bosses come home to their dens,
  and the hunt moves on, though never past 99.5% (Mister Hush comes after you wake, not in your sleep). Food and buffs
  are not used up.
- **Campfires** triple out-of-combat healing within 4.5 tiles.
- **Waystones:** stand by one and pick another on the map to travel there.
- **Map Table:** "Share maps" adds everything you have uncovered to the table's chart and copies the table's chart onto
  your map, so whoever uses it after you sees what you have seen, and you see what they had. Only those who may use the
  table do (its builder and their guild in an own-camps world; everyone in a shared camp). Each table keeps its own
  chart; taking it down loses it. Costs 12 Whisperwood timber, 4 of the land's first creature drop and 8 stone.
- **Ward Totem:** no wild spawns within 18 tiles.
- **Mirror:** stand by one (within 3 tiles) to open the character maker and change how you look.

## Your character

Heroes are drawn from 20 choices, made in the character maker (src/ui/maker.ts, options in src/data/looks.ts): body
(masculine or feminine), build (average, slim, broad), height (average, short, tall), 14 skin tones (four of them
fantasy colours), ears (round, pointed, long, cat ears, little horns), eyes (6 shapes, 9 colours), brows, nose, mouth,
face marks (freckles, rosy cheeks, scar, eyepatch, war paint, cheek rune, stitches), 14 hair styles in 14 colours,
8 beards, 7 outfits in 15 colours, 9 trouser colours, an extra (scarf, cape, flower, bandana, glasses, earrings,
satchel), and a left arm and right leg (hook hand, wooden, clockwork, bandaged, tattooed, tied sleeve; peg leg,
clockwork, bandaged). The preview turns and walks; "Surprise me" rolls a whole character. Heroes stay 18 x 26 pixels
like before. Armour recolours the clothes; a helmet hides the top of the hair, not what hangs below it, and horns
poke through.

- **A new game** makes the character on its first screen, with your name and the difficulty.
- **A friend's world, the first time you join it:** the maker opens before you step in. The world goes on for everyone
  else; you are not in it (not drawn, not counted, not hurt) until you press Step in, and the host then says you have
  joined. Coming back to the same world later skips the maker: you keep the character you made there.
- **Later:** build a Mirror and use it.
- Your last character is kept in your save and is where the next new world's maker starts.

## Combat

- **Player:** 100 health, 100 stamina (regains 30/s when not sprinting or rolling), speed 5.4 tiles/s.
  Sprint x1.4 for 12 stamina/s. Dodge roll: 20 stamina, 0.3 s, invulnerable for 0.42 s.
- **Damage taken** = hit x (1 - armour / (armour + 6 x hit)). Crit chance 5% + gear (cap 75%), crit damage +50% + gear.
  Life steal caps at 15% (and 4% of max health per hit). Gear move speed caps at +40%, cooldown cut at 60%.
- **Healing:** out-of-combat regen starts 5 s after the last hit.

| Weapon | Damage x | Swings/s | Reach | Skill (cooldown) |
|---|---|---|---|---|
| Fists | 1 | 2.6 | 1.25 | Haymaker (5 s): 4x punch, knockback, stun |
| Sword | 1 | 2.2 | 1.8 | Whirl (6 s): 2.2x all around |
| Battleaxe | 1.55 | 1.35 | 1.7 | Cleave (7 s): a thrown axe that cuts through a line |
| Spear | 1.1 | 1.9 | 2.8 | Lunge (5 s): dash forward, 2x along the line |
| Dagger | 0.58 | 4.2 | 1.35 | Flurry (6 s): six stabs, +50% crit chance; +15% crit always |
| Warhammer | 2.3 | 0.9 | 1.9 (full circle) | Quake (9 s): 2.5x within 4 tiles, stuns |
| Bow | 0.95 | 1.8 | 11 | Volley (6 s): five arrows in a fan |
| Staff | 0.8 | 1.6 | 10, bolts pierce 3 | Nova (8 s): a ring of 14 bolts |

Bosses are never knocked back and are only briefly stunned.

- **Healing draughts** (Q): drinks the best one held. Heals max(45 x 2.3^tier, 30% of max health), 10 s cooldown;
  the Bigger Flask line raises both.
- **Stews** (10 minutes, one at a time): max health x(1.2 + 0.08 x tier) and extra regen.
- **Elixirs** (5 minutes): Fury (damage x1.5), the Hare (attack speed +20%, move +10%), Fortune (+40 luck).
- **Death:** you lose the difficulty's share of carried Souls, then after 5 s wake at your bed (or by the stone) with
  full health and 3 s of protection.

## The Bestiary

The Bestiary (K, or its button by Feats) has two tabs. **Creatures** lists every creature you have seen (one that came
within 12 tiles), grouped by land: its look, what it is (a land's creature, mini-boss or master), its level there, what
it drops and how often, and how many you have beaten in this world. **Items** lists every material, tool and piece of
gear you have carried, with where it comes from: what gathers it and where, which creatures drop it, what makes it and
from what. Nothing you have not met is shown, only a count of how many there are. What you have seen is kept per save
(profile.seen `b_<creature>` / `i_<item>`) across worlds and universes (src/ui/lore.ts, src/ui/bestiary.ts).

## Achievements

665 in all, 40 hidden until earned.

| Category | Count |
|---|---|
| Soulstone | 110 |
| Combat | 119 |
| Crafting | 45 |
| Building | 61 |
| Exploring | 39 |
| Story | 41 |
| Ascension | 37 |
| Timing | 108 |
| Mastery | 80 |
| Together | 25 |

Each player's counters in a universe (kills, strikes, crafts...) are folded into lifetime counters on their own save
as they grow. Running totals add only the increase; "best" counters keep the highest; best times keep the lowest.
Other conditions read the current universe or the profile (universes, Echoes, wins). Checks run about once a second.
Each achievement held adds 0.4% to all Souls (counted when a universe starts).

## Co-op

- Up to 4 players. Hosting and joining need a Shoallhell sign-in. Join with a room code, or a friend invite from the
  friends list.
- The host runs the rules at 60 steps a second. Guests move themselves on their own copy and send their stick, aim,
  buttons and position 15 times a second; the host accepts the position if it is a believable distance and not in a wall.
  Everything else a guest does (strike, craft, build, buy...) is sent as an intent. Debug intents from guests are ignored.
- The host sends a small "dyn" picture 12 times a second (players, enemies, shots, Souls, hunt, Mister Hush) and a full copy
  of the rest once a second; the world map goes with it when it changes, and every 30 s.
- Someone new to a world makes their character first (see Your character); the host keeps them out of the world until
  their look arrives.
- Gear, the hand bar, the backpack and its materials, food buffs and the bed are always each player's own. Only the host can open the Rift Gate or leave
  the universe.

### Shared camp or own camps

Chosen when a world starts, and fixed for its life (`Run.split`).

- **Shared camp** (0, the default): one Soulstone, one purse of Souls, one set of
  auto-breakers, upgrades, Paths and Pacts for everyone. Anything built can be used by anyone.
- **Own camps** (1): every player has a camp of their own. The host's Soulstone stands at the world centre; each other
  player who joins gets the next free site on a ring 17 tiles out (six sites side by side, each in a clearing that every
  world has), and keeps it if they leave and come back. Each camp has its own Souls, Souls earned, Soulstone (health,
  cracks, clean stone), auto-breakers, upgrades, Paths, Pacts and tool tiers. Striking hits only your own
  stone; auto-breakers feed their own camp, and only while their owner is here. Kill Souls, drops, chest rewards,
  gathered materials and planter harvests go to whoever earned them; crafting, building, tempering, rerolling, Spirit
  lights and Soul Cannon charges are paid by whoever does them; a fall costs the fallen player's own Souls. Piece limits
  (one Rift Gate, one Soul Cannon) are per camp. Beaten bosses, lit shrines, freed villagers, the hunt
  and Mister Hush are the world's.
- **Guilds** (own camps only): invite a player (this founds a guild if you have none); they accept. Guild members use
  each other's stations, planters and cannon, take down each other's pieces (what they cost goes back to the builder),
  and see each other on the map. A founder who leaves passes the guild on; a guild of one is no guild.
- **Mister Hush** becomes mortal when any camp's Soulstone shatters, and the hunt jumps to full. Raids go for every camp
  whose owner is here (each camp gets a raid the size one player would face). The banishing rite can be held at any
  Soulstone. The host's Echoes and achievements count the host's camp; a guest's achievements count their own.
- **Recipes and pieces** (every world) show, and can be made, only once every material they need has been held at
  least once in your camp, or carried by you (Souls don't count).

### A bigger party is harder

Each factor is 1 + k x (players in the room - 1) (`B.party`); one player is never changed. Players away don't count.

| Players | Enemy health (k 1) | Damage of aimed attacks (k 0.5) | Crowds, camp guards, ghosts, boss helpers (k 0) | Raid hunters (k 0.35) | Hunt speed (k 0.1) |
|---|---|---|---|---|---|
| 1 | x1 | x1 | x1 | x1 | x1 |
| 2 | x2 | x1.5 | x1 | x1.35 | x1.1 |
| 3 | x3 | x2 | x1 | x1.7 | x1.2 |
| 4 | x4 | x2.5 | x1 | x2.05 | x1.3 |

- Health covers bosses and Mister Hush. When someone joins or leaves, every living enemy's health follows at once (a boss
  at half health stays at half).
- Wild crowds count the players within 28 tiles of each other, so a group draws one bigger crowd and players apart each
  draw their own.
- Damage grows only for attacks aimed at one player (melee, shots, charges); area attacks (slams, novas, leaps) already
  catch everyone standing together. Crowds keep their numbers and each creature carries the party's health.
- Why these numbers: a team's damage grows about linearly with players, and so does enemy health. More creatures on
  top, or health growing faster, made four players on Normal lose the late lands in the check below.
- Checked in the real rules by `npm run balance` (tests/sim/party.ts): bots that roll a quarter-second after an
  attack's aim holds, with that land's gear (sword, spear, hammer, axe), summon a lair boss and fight it, its escort and
  the director's crowds; like people, they come from the side toward home, spread to their own sides of what they fight
  and go for the boss once it is in sight. In every land (two seeds each): one player on Normal wins in 13-83 s without
  falling, four on Normal win (20-77 s), four on Impossible lose every fight but one in the meadow (230 s, 4 falls; the
  others end with the boss at 76-100% after 10 minutes), and one player still in the last land's gear (about ten levels
  under the boss) never scratches it. One player who sidesteps instead of rolling (sprinting out of what it saw a
  reaction time ago) takes 1.6-6.5 times the damage and loses the frost and Hushwold bosses; the check needs at least 1.5
  times in every land.

## Saves

- Saved on the device first (`localStorage`), every 12 s while playing, and when the tab is hidden or closed.
  Enemies and shots are not saved; they come back from the world.
- Saves carry a version. Loading fills in anything an older save lacks. A save that won't load is moved aside, never
  wiped, and a fresh one starts. Erasing only happens from the Settings button.
- **Cloud sync** (optional, game id `its`): when signed in, the save goes up shortly after it changes and when the device
  comes back online. On another device the save with more universes wins (newer on a tie); the other is kept as a local backup.

## Away rule

Time only passes while the game is open. A gap of more than about a minute (the computer slept) is not played. Solo
worlds pause while menus and cutscenes are open. In a hidden tab a solo world takes an idle step each second:
auto-breakers keep earning and the hunt keeps filling, but creatures stand still, and the hunt stops at 99.5%, so the
Mister Hush never arrives while you are away.
