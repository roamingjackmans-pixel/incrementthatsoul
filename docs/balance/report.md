# Balance report

Wall-clock time of this `npm run balance` run: **0 min 30 s** (21 campaigns spread over 6 test files that Vitest runs in parallel; the hard limit is 10 minutes, and each file times out at 10 minutes).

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
Paths share one price ladder: the n-th rank owned (in any Path) costs 400 × 10^(n-1); the Hollow King has 3.0e13 health and hits for 6.0e8.

## Headline

- **Hours to a win-capable state** (stone shattered and a way to beat the King in hand): median **52.8 h** over 12 campaigns (6 strategies × 2 seeds), range 50.6–59.9 h.
- **The stone shatters** in universe 6–7; 6 of 12 campaigns break it in universe 6, 4.0–10.2 h into that universe (its hunt lasts about 11.4 h).
- **Every strategy is viable**: the furthest strategy average is +12% from the median (target ±25%).
- **The King cannot be beaten in universe 1**: the Soulstone never breaks there (while it stands he takes no damage), and even if he could be hurt the strongest universe-1 bot would need 3.6e4 hours of uninterrupted hitting.
- **Order matters**: keeping the Paths in step instead of one at a time changes first-universe souls by -0.2 / -0.8 / +0.7 orders of magnitude (might / legion / craft) but only +2% / +3% / -3% on the whole campaign; buying the Echo tree in a poor order changes the whole campaign by +18% / +21% / +8%.

## Hours per universe, per strategy (seed 1)

| strategy | U1 | U2 | U3 | U4 | U5 | U6 | U7 | stone shatters | win-capable at | route | King: slay s / hit % |
|---|---|---|---|---|---|---|---|---|---|---|---|
| craft-focus | 6.6t | 4.2 | 9.4 | 10.2 | 8.8 | 8.8 | 6.0★ | U7 at 6.0 h | 54.2 h | banish | 169 / 19 |
| craft-spread | 6.6 | 8.1 | 9.7 | 9.2 | 9.0 | 8.9★ |  | U6 at 8.9 h | 51.5 h | banish | 243 / 40 |
| legion-focus | 6.7t | 6.5 | 9.7 | 9.5 | 9.0 | 9.2★ |  | U6 at 9.2 h | 50.6 h | banish | 203 / 38 |
| legion-spread | 6.6 | 8.3 | 9.7 | 9.0 | 8.8 | 10.2★ |  | U6 at 10.2 h | 52.8 h | banish | 136 / 35 |
| might-focus | 6.6 | 8.3 | 9.7 | 9.0 | 9.0 | 11.4 | 4.1★ | U7 at 4.1 h | 58.2 h | slay | 103 / 24 |
| might-spread | 6.6 | 8.3 | 9.7 | 9.2 | 9.0 | 11.4 | 4.0★ | U7 at 4.0 h | 58.3 h | banish | 148 / 23 |

★ the universe where the King was beaten (hours until the win); t: left by tearing a way out (no Rift Gate yet).

Mean hours of the universes the bots left (every main campaign): U1 6.6 h · U2 7.3 h · U3 9.6 h · U4 9.4 h · U5 8.9 h · U6 10.6 h.

## Strategies against each other (both seeds)

| strategy | total h (mean) | vs median | stone shatters | souls earned in U1 | U1 hours to 1e20 stone damage |
|---|---|---|---|---|---|
| craft-focus | 53.4 | +1% | U7, U7 | 1.3e19 | not reached |
| craft-spread | 51.9 | -2% | U6, U6 | 7.2e19 | not reached |
| legion-focus | 51.1 | -3% | U6, U6 | 1.5e21 | 3.7 |
| legion-spread | 52.6 | 0% | U6, U6 | 2.3e20 | 5.8 |
| might-focus | 58.2 | +10% | U7, U7 | 2.0e20 | 6.3 |
| might-spread | 59.1 | +12% | U7, U7 | 1.2e20 | 6.5 |

## How much order changes things

**Path order.** "focus" buys the main Path first (the others only once it is well ahead); "spread" keeps the three in
step, the main one a little ahead. Every rank, in whichever Path, makes the next one ×10 dearer.

| lean | U1 souls, focus → spread | U1 hours to 1e20 stone damage, focus → spread | whole campaign, focus → spread |
|---|---|---|---|
| might | 2.0e20 → 1.2e20 (-0.2 orders) | 6.3 → 6.5 (+3%) | 58.2 → 59.1 h (+2%) |
| legion | 1.5e21 → 2.3e20 (-0.8 orders) | 3.7 → 5.8 (+57%) | 51.1 → 52.6 h (+3%) |
| craft | 1.3e19 → 7.2e19 (+0.7 orders) | – → – (–) | 53.4 → 51.9 h (-3%) |

**Echo tree order.** The spread bots again, but buying Echo Chamber (more Echoes) and Soul Memory late and the combat
nodes first:

| strategy | good order | poor order | difference |
|---|---|---|---|
| craft-spread | 51.5 h (stone U6) | 60.7 h (stone U7) | +18% |
| legion-spread | 52.8 h (stone U6) | 63.8 h (stone U7) | +21% |
| might-spread | 58.3 h (stone U7) | 63.1 h (stone U7) | +8% |

Within a universe the order changes a great deal. Over a whole campaign the Echo tree pulls every build toward the
same end point, so the Path order alone moves the finish by only a few percent; a poor Echo order can cost a universe.

## What gear costs, in minutes of income

A sword of each land at the moment that land first opens (its boss before it beaten; the first land two minutes in),
in minutes of the auto-breakers' income right then: that land / the next / two ahead. Median over every main campaign.
Prices are the larger of the listed price × 2 and 1 / 4 / 20 / 60 minutes of income (older land / own / next / two ahead, then ×3 a land).

| universe | land 1 | land 2 | land 3 | land 4 | land 5 | land 6 |
|---|---|---|---|---|---|---|
| U1 | 4.1 / 173 / 121 h | 4.0 / 20 / 365 | 4.0 / 20 / 60 | 4.0 / 20 / 60 | 4.0 / 20 / 60 | 4.0 / 20 / 60 |
| U2 | 4.0 / 20 / 60 | 4.0 / 20 / 60 | 4.0 / 20 / 60 | 4.0 / 20 / 60 | 4.0 / 20 / 60 | 4.0 / 20 / 60 |
| U3 | 4.0 / 20 / 60 | 4.0 / 20 / 60 | 4.0 / 20 / 60 | 4.0 / 20 / 60 | 4.0 / 20 / 60 | 4.0 / 20 / 60 |
| U4 | 4.0 / 20 / 60 | 4.0 / 20 / 60 | 4.0 / 20 / 60 | 4.0 / 20 / 60 | 4.0 / 20 / 60 | 4.0 / 20 / 60 |
| U5 | 4.0 / 20 / 60 | 4.0 / 20 / 60 | 4.0 / 20 / 60 | 4.0 / 20 / 60 | 4.0 / 20 / 60 | 4.0 / 20 / 60 |
| U6 | 4.0 / 20 / 60 | 4.0 / 20 / 60 | 4.0 / 20 / 60 | 4.0 / 20 / 60 | 4.0 / 20 / 60 | 4.0 / 20 / 60 |

## Other players and difficulties

| run | total h | stone shatters | hours per universe |
|---|---|---|---|
| legion-spread, casual (25% at the stone, 2 strikes/s) | 58.9 | U7 at 5.5 h | 6.6 / 6.8 / 9.7 / 9.8 / 9.0 / 11.4 / 5.5 |
| legion-spread on difficulty 1 | 56.9 | U6 at 7.5 h | 9.2 / 11.6 / 10.3 / 9.2 / 9.0 / 7.5 |
| legion-spread on difficulty 7 | 44.2 | U7 at 3.6 h | 4.9 / 4.5 / 7.2 / 7.6 / 8.0 / 8.4 / 3.6 |
| legion-spread, keen (60% at the stone, 6 strikes/s) | 47.5 | U6 at 4.7 h | 6.6 / 8.3 / 9.7 / 9.0 / 9.0 / 4.7 |
| might-focus, casual (25% at the stone, 2 strikes/s) | 69.0 | U8 at 5.4 h | 6.6 / 7.6 / 9.7 / 10.3 / 9.0 / 9.0 / 11.4 / 5.4 |
| might-focus, keen (60% at the stone, 6 strikes/s) | 49.5 | U6 at 6.7 h | 6.7 / 8.6 / 9.7 / 9.0 / 8.8 / 6.7 |

## Detail: one campaign (legion-spread, seed 1)

| U | hours | left by | Echoes | souls earned | stone | bosses | Path ranks m/l/c | Pacts | weapon tier, mean quality | damage/s | health | achievements |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 6.6 | rift | 9.2e2 | 2.2e20 | 2.2e-23% | 3 | 5/8/5 | idle, engine, foundry, tide | -1, 0.6 | 1.1e2 | 1.8e3 | 0 |
| 2 | 8.3 | rift | 1.8e5 | 1.3e29 | 1.3e-14% | 6 | 8/11/7 | idle, engine, foundry, tide | -1, 3.8 | 4.7e4 | 1.1e5 | 94 |
| 3 | 9.7 | rift | 3.2e7 | 9.2e35 | 9.2e-8% | 6 | 11/12/10 | idle, engine, foundry, tide | 7, 4.9 | 1.1e8 | 1.2e7 | 136 |
| 4 | 9.0 | rift | 6.5e8 | 1.4e41 | 1.4e-2% | 6 | 12/12/12 | idle, engine, foundry, tide | 7, 6.4 | 1.4e10 | 2.4e8 | 157 |
| 5 | 8.8 | rift | 2.2e9 | 4.5e43 | 4.5e0% | 6 | 12/12/12 | idle, engine, foundry, tide | 7, 5.7 | 7.2e10 | 9.9e8 | 172 |
| 6 | 10.2 | win | 1.9e10 | 1.0e45 | shattered | 6 | 12/12/12 | idle, engine, foundry, tide | 7, 5.7 | 2.2e11 | 1.8e9 | 180 |

## The Hollow King

- While the cursed stone stands he takes no damage and heals 4% of his health a second.
- Once it has shattered he has 3.0e13 health on Normal. The bots' damage at that point would slay him in 75–410 s of uninterrupted hitting, and one of his slams takes 19–51% of their health, so the fight needs dodging.
- In universe 1 the bots deal 1.4e1–2.3e5 damage a second and have 2.4e2–1.6e5 health: one of his blows kills them, and they could not dent him even if the stone let them.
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
- Campaign time summed over all runs: 150 s.
