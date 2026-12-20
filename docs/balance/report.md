# Balance report

Wall-clock time of this `npm run balance` run: **0 min 19 s** (21 campaigns spread over 6 test files that Vitest runs in parallel; the hard limit is 10 minutes, and each file times out at 10 minutes).

A bot plays whole campaigns of the Soulstone economy with the game's own functions (sps, strikePower, genCost,
buyGen, buyUpgrade, buyPath, choosePact, echoGain, flee, startUniverse, buyEcho, craft, temper, reroll,
enemyHp/enemyDmg/enemySouls) in 5-second economy steps. Fighting, walking and gathering are abstracted: the bot farms
the deepest land whose creatures die in 5 s and take under a third of its health a hit, beats a land's boss once it
can inside 90 s without being three-shot (and not before half an hour per land), and is assumed to gather the
materials its crafting needs. It strikes 4 times a second for the first 40% of every ten minutes (it stands at the
stone that long) and spends the rest in the world. It buys whichever auto-breaker or upgrade pays for itself
soonest, Path ranks in its Path order, the Pact that adds most to its income, and Echo nodes cheapest-first by its
weights. It leaves a universe when the Hollow King arrives (through a Rift Gate once Mother Weaver is down), or
earlier once Echoes per hour have fallen well below their best. Difficulty is Normal (4) unless stated.

Key numbers: Soulstone health 1.0e45; hunt 7 / 8 / 8.5 / 9 / 9.5 / 10 h; Echoes = 1 × (earned / 1.0e7)^0.21;
Paths cost 400 × 100^rank × 1.7^(ranks in the other two); the Hollow King has 3.0e13 health and hits for 6.0e8.

## Headline

- **Hours to a win-capable state** (stone shattered and a way to beat the King in hand): median **48.0 h** over 12 campaigns (6 strategies × 2 seeds), range 46.4–57.5 h.
- **The stone shatters** in universe 6–7; 11 of 12 campaigns break it in universe 6, 4.1–8.7 h into that universe (its hunt lasts about 11.4 h).
- **Every strategy is viable**: the furthest strategy average is +13% from the median (target ±25%).
- **The King cannot be beaten in universe 1**: the Soulstone never breaks there (while it stands he takes no damage), and even if he could be hurt the strongest universe-1 bot would need 2.1e4 hours of uninterrupted hitting.
- **Order matters**: keeping the Paths in step instead of one at a time changes first-universe souls by +1.9 / +1.2 / +1.9 orders of magnitude (might / legion / craft) but only -12% / +2% / -3% on the whole campaign; buying the Echo tree in a poor order changes the whole campaign by +10% / +3% / +21%.

## Hours per universe, per strategy (seed 1)

| strategy | U1 | U2 | U3 | U4 | U5 | U6 | U7 | stone shatters | win-capable at | route | King: slay s / hit % |
|---|---|---|---|---|---|---|---|---|---|---|---|
| craft-focus | 6.7 | 8.6 | 9.2 | 9.0 | 8.8 | 5.7★ |  | U6 at 5.7 h | 48.0 h | slay | 107 / 17 |
| craft-spread | 6.7 | 8.6 | 9.3 | 8.8 | 8.8 | 4.1★ |  | U6 at 4.1 h | 46.4 h | banish | 160 / 19 |
| legion-focus | 6.7 | 8.6 | 9.0 | 9.0 | 9.2 | 5.5★ |  | U6 at 5.5 h | 48.1 h | slay | 124 / 20 |
| legion-spread | 6.7 | 8.9 | 8.8 | 8.8 | 10.8 | 6.1★ |  | U6 at 6.1 h | 50.2 h | slay | 76 / 19 |
| might-focus | 6.7 | 8.3 | 9.3 | 9.0 | 9.0 | 8.7★ |  | U6 at 8.7 h | 51.1 h | banish | 174 / 19 |
| might-spread | 6.7 | 8.6 | 8.8 | 8.8 | 8.8 | 6.2★ |  | U6 at 6.2 h | 48.0 h | slay | 76 / 19 |

★ the universe where the King was beaten (hours until the win); t: left by tearing a way out (no Rift Gate yet).

Mean hours of the universes the bots left (every main campaign): U1 6.7 h · U2 8.6 h · U3 9.1 h · U4 8.9 h · U5 9.0 h · U6 11.4 h.

## Strategies against each other (both seeds)

| strategy | total h (mean) | vs median | stone shatters | souls earned in U1 | U1 hours to 1e20 stone damage |
|---|---|---|---|---|---|
| craft-focus | 47.8 | -1% | U6, U6 | 2.8e21 | 3.4 |
| craft-spread | 46.6 | -3% | U6, U6 | 2.1e23 | 2.5 |
| legion-focus | 48.1 | +0% | U6, U6 | 1.5e22 | 2.6 |
| legion-spread | 49.2 | +2% | U6, U6 | 2.7e23 | 2.2 |
| might-focus | 54.3 | +13% | U6, U7 | 1.0e21 | 4.3 |
| might-spread | 48.0 | 0% | U6, U6 | 9.0e22 | 2.4 |

## How much order changes things

**Path order.** "focus" buys the main Path first (the others only once it is well ahead); "spread" keeps the three in
step, the main one a little ahead. A rank of the same Path is ×100 dearer, a rank in another ×1.7.

| lean | U1 souls, focus → spread | U1 hours to 1e20 stone damage, focus → spread | whole campaign, focus → spread |
|---|---|---|---|
| might | 1.0e21 → 9.0e22 (+1.9 orders) | 4.3 → 2.4 (-45%) | 54.3 → 48.0 h (-12%) |
| legion | 1.5e22 → 2.7e23 (+1.2 orders) | 2.6 → 2.2 (-16%) | 48.1 → 49.2 h (+2%) |
| craft | 2.8e21 → 2.1e23 (+1.9 orders) | 3.4 → 2.5 (-26%) | 47.8 → 46.6 h (-3%) |

**Echo tree order.** The spread bots again, but buying Echo Chamber (more Echoes) and Soul Memory late and the combat
nodes first:

| strategy | good order | poor order | difference |
|---|---|---|---|
| craft-spread | 46.4 h (stone U6) | 51.0 h (stone U6) | +10% |
| legion-spread | 50.2 h (stone U6) | 51.5 h (stone U6) | +3% |
| might-spread | 48.0 h (stone U6) | 58.0 h (stone U7) | +21% |

Within a universe the order changes a great deal. Over a whole campaign the Echo tree pulls every build toward the
same end point, so the Path order alone moves the finish by only a few percent; a poor Echo order can cost a universe.

## Other players and difficulties

| run | total h | stone shatters | hours per universe |
|---|---|---|---|
| legion-spread, casual (25% at the stone, 2 strikes/s) | 50.6 | U6 at 8.4 h | 6.7 / 8.9 / 8.8 / 9.0 / 8.8 / 8.4 |
| legion-spread on difficulty 1 | 51.0 | U6 at 4.7 h | 9.3 / 10.0 / 9.2 / 9.0 / 8.8 / 4.7 |
| legion-spread on difficulty 7 | 37.9 | U6 at 3.5 h | 5.0 / 6.5 / 7.2 / 7.6 / 8.0 / 3.5 |
| legion-spread, keen (60% at the stone, 6 strikes/s) | 44.5 | U5 at 10.7 h | 6.7 / 8.8 / 9.2 / 9.0 / 10.7 |
| might-focus, casual (25% at the stone, 2 strikes/s) | 62.4 | U7 at 8.2 h | 6.7 / 8.1 / 9.7 / 9.0 / 9.3 / 11.4 / 8.2 |
| might-focus, keen (60% at the stone, 6 strikes/s) | 48.7 | U6 at 6.2 h | 6.7 / 8.6 / 9.5 / 8.8 / 8.8 / 6.2 |

## Detail: one campaign (legion-spread, seed 1)

| U | hours | left by | Echoes | souls earned | stone | bosses | Path ranks m/l/c | Pacts | weapon tier, mean quality | damage/s | health | achievements |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 6.7 | rift | 5.3e3 | 2.6e23 | 2.6e-20% | 6 | 7/9/6 | idle, engine, foundry, tide | 7, 3.6 | 1.9e5 | 1.6e5 | 0 |
| 2 | 8.9 | rift | 1.8e6 | 6.0e32 | 6.0e-11% | 6 | 12/12/12 | idle, engine, foundry, tide | 7, 4.1 | 1.3e7 | 3.0e6 | 108 |
| 3 | 8.8 | rift | 2.0e8 | 4.5e38 | 4.5e-5% | 6 | 12/12/12 | idle, engine, foundry, tide | 7, 5.4 | 1.9e9 | 7.9e7 | 147 |
| 4 | 8.8 | rift | 1.4e9 | 5.5e42 | 5.5e-1% | 6 | 12/12/12 | idle, engine, foundry, tide | 7, 6.3 | 3.9e10 | 4.4e8 | 167 |
| 5 | 10.8 | rift | 3.2e9 | 2.8e44 | 2.8e1% | 6 | 12/12/12 | idle, engine, foundry, tide | 7, 6.4 | 3.3e11 | 2.6e9 | 175 |
| 6 | 6.1 | win | 1.9e10 | 1.0e45 | shattered | 6 | 12/12/12 | idle, engine, foundry, tide | 7, 6.4 | 3.9e11 | 2.9e9 | 185 |

## The Hollow King

- While the cursed stone stands he takes no damage and heals 4% of his health a second.
- Once it has shattered he has 3.0e13 health on Normal. The bots' damage at that point would slay him in 76–185 s of uninterrupted hitting, and one of his slams takes 16–22% of their health, so the fight needs dodging.
- In universe 1 the bots deal 3.0e4–4.1e5 damage a second and have 4.1e4–2.4e5 health: one of his blows kills them, and they could not dent him even if the stone let them.
- The Soul Cannon costs 20 minutes of the auto-breakers per shot (34% of his health); the banishing rite takes 180 s at the clean stone with all six shrines lit.

## Caveats

- Fights are a model, not a simulation: the bot never dies, never misses and needs no travel time between kills, so
  it clears all six lands in the first universe. Later universes add only +0.6 enemy levels each while the Echo tree
  multiplies damage enormously, so ordinary creatures stop being a threat long before universe 6.
- Late in a campaign most income comes from strikes while standing at the stone (Second Self, the Path of Might and
  Scarred Knuckles multiply them), so time away from the stone costs a lot; the casual and keen rows show how far
  that moves the finish.
- Achievements are the real ones, fed by the bot's economy plus a steady trickle of the counters a person piles up
  (kills, trees, steps...) that the bot does not simulate one by one.
- Campaign time summed over all runs: 94 s.
