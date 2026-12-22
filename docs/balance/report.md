# Balance report

Wall-clock time of this `npm run balance` run: **2 min 39 s** (21 campaigns spread over 6 test files that Vitest runs in parallel; the hard limit is 10 minutes, and each file times out at 10 minutes).

A bot plays whole campaigns of the Soulstone economy with the game's own functions (sps, strikePower, genCost,
buyGen, buyUpgrade, buyPath, choosePact, echoGain, flee, startUniverse, buyEcho, craft, temper, reroll,
enemyHp/enemyDmg/enemySouls) in 5-second economy steps. Fighting, walking and gathering are abstracted: the bot farms
the deepest land whose creatures die in 5 s and take under a third of its health a hit, beats a land's boss once it
can inside 90 s without being three-shot (and not before half an hour per land), and is assumed to gather the
materials its crafting needs. It strikes 4 times a second for the first 40% of every ten minutes (it stands at the
stone that long) and spends the rest in the world. It buys whichever auto-breaker or upgrade pays for itself
soonest, Path ranks in its Path order, the Pact that adds most to its income, and Echo nodes cheapest-first by its
weights. It leaves a universe when Mister Hush arrives (through a Rift Gate once Mother Weaver is down), or
earlier once Echoes per hour have fallen well below their best. Difficulty is Normal (4) unless stated.

Key numbers: Soulstone health 1.0e45; hunt 7 / 8 / 8.5 / 9 / 9.5 / 10 h; Echoes = 1 × (earned / 1.0e7)^0.21;
Paths share one price ladder: the n-th rank owned (in any Path) costs 400 × 10^(n-1); Mister Hush has 3.0e13 health and hits for 6.0e8.

## Headline

- **Hours to a win-capable state** (stone shattered and a way to beat Mister Hush in hand): median **58.6 h** over 12 campaigns (6 strategies × 2 seeds), range 49.8–62.5 h.
- **The stone shatters** in universe 6–7; 1 of 12 campaigns break it in universe 6, 4.2–9.2 h into that universe (its hunt lasts about 11.4 h).
- **Every strategy is viable**: the furthest strategy average is +10% from the median (target ±25%).
- **Mister Hush cannot be beaten in universe 1**: the Soulstone never breaks there (while it stands he takes no damage), and even if he could be hurt the strongest universe-1 bot would need 1.8e4 hours of uninterrupted hitting.
- **Order matters**: keeping the Paths in step instead of one at a time changes first-universe souls by +1.1 / -0.4 / -2.0 orders of magnitude (might / legion / craft) but only +1% / +7% / -1% on the whole campaign; buying the Echo tree in a poor order changes the whole campaign by +17% / +10% / +11%.

## Hours per universe, per strategy (seed 1)

| strategy | U1 | U2 | U3 | U4 | U5 | U6 | U7 | stone shatters | win-capable at | route | Hush: slay s / hit % |
|---|---|---|---|---|---|---|---|---|---|---|---|
| craft-focus | 6.6 | 8.6 | 9.7 | 8.8 | 8.5 | 11.4 | 5.7★ | U7 at 5.7 h | 59.5 h | banish | 234 / 22 |
| craft-spread | 6.5 | 8.0 | 9.6 | 8.5 | 8.7 | 11.4 | 5.7★ | U7 at 5.7 h | 58.4 h | banish | 246 / 20 |
| legion-focus | 6.7 | 8.5 | 8.3 | 8.3 | 8.2 | 11.4 | 4.4★ | U7 at 4.4 h | 55.9 h | banish | 213 / 29 |
| legion-spread | 6.6 | 8.6 | 8.8 | 8.5 | 8.0 | 11.4 | 4.4★ | U7 at 4.4 h | 56.4 h | banish | 382 / 34 |
| might-focus | 6.7 | 8.3 | 9.7 | 8.2 | 8.3 | 11.4 | 9.0★ | U7 at 9.0 h | 61.7 h | slay | 123 / 23 |
| might-spread | 6.6 | 8.6 | 9.6 | 8.5 | 8.7 | 11.4 | 9.0★ | U7 at 9.0 h | 62.5 h | banish | 171 / 21 |

★ the universe where Mister Hush was beaten (hours until the win); t: left by tearing a way out (no Rift Gate yet).

Mean hours of the universes the bots left (every main campaign): U1 6.6 h · U2 8.5 h · U3 9.3 h · U4 8.5 h · U5 8.4 h · U6 11.4 h.

## Strategies against each other (both seeds)

| strategy | total h (mean) | vs median | stone shatters | souls earned in U1 | U1 hours to 1e20 stone damage |
|---|---|---|---|---|---|
| craft-focus | 59.1 | +1% | U7, U7 | 1.2e22 | 4.3 |
| craft-spread | 58.7 | +0% | U7, U7 | 3.7e20 | 6.0 |
| legion-focus | 52.9 | -10% | U7, U6 | 6.6e22 | 3.2 |
| legion-spread | 56.6 | -3% | U7, U7 | 2.8e22 | 4.2 |
| might-focus | 59.9 | +2% | U7, U7 | 1.6e21 | 3.9 |
| might-spread | 60.8 | +4% | U7, U7 | 2.0e22 | 4.3 |

## How much order changes things

**Path order.** "focus" buys the main Path first (the others only once it is well ahead); "spread" keeps the three in
step, the main one a little ahead. Every rank, in whichever Path, makes the next one ×10 dearer.

| lean | U1 souls, focus → spread | U1 hours to 1e20 stone damage, focus → spread | whole campaign, focus → spread |
|---|---|---|---|
| might | 1.6e21 → 2.0e22 (+1.1 orders) | 3.9 → 4.3 (+11%) | 59.9 → 60.8 h (+1%) |
| legion | 6.6e22 → 2.8e22 (-0.4 orders) | 3.2 → 4.2 (+32%) | 52.9 → 56.6 h (+7%) |
| craft | 1.2e22 → 3.7e20 (-2.0 orders) | 4.3 → 6.0 (+40%) | 59.1 → 58.7 h (-1%) |

**Echo tree order.** The spread bots again, but buying Echo Chamber (more Echoes) and Soul Memory late and the combat
nodes first:

| strategy | good order | poor order | difference |
|---|---|---|---|
| craft-spread | 58.4 h (stone U7) | 68.1 h (stone U8) | +17% |
| legion-spread | 56.4 h (stone U7) | 62.0 h (stone U7) | +10% |
| might-spread | 62.5 h (stone U7) | 69.1 h (stone U8) | +11% |

Within a universe the order changes a great deal. Over a whole campaign the Echo tree pulls every build toward the
same end point, so the Path order alone moves the finish by only a few percent; a poor Echo order can cost a universe.

## What gear costs, in minutes of income

A sword of each land at the moment that land first opens (its boss before it beaten; the first land two minutes in),
in minutes of the auto-breakers' income right then: that land / the next / two ahead, then that income in souls a
second. Median over every main campaign.
Prices are the larger of the listed price × 2 and 1 / 4 / 20 / 60 minutes of income (older land / own / next / two ahead, then ×3 a land).

| universe | land 1 | land 2 | land 3 | land 4 | land 5 | land 6 |
|---|---|---|---|---|---|---|
| U1 | 4.0 / 49 / 34 h · 1/s | 3.6 / 20 / 123 · 770/s | 3.4 / 20 / 76 · 5.3e+4/s | 3.3 / 20 / 60 · 5.2e+7/s | 3.3 / 20 / 60 · 5.7e+8/s | 3.3 / 20 / 60 · 6.4e+10/s |
| U2 | 3.3 / 20 / 60 · 2.9e+9/s | 3.3 / 20 / 60 · 1.6e+16/s | 3.3 / 20 / 60 · 2.9e+21/s | 3.3 / 20 / 60 · 6.3e+22/s | 3.3 / 20 / 60 · 1.6e+23/s | 3.3 / 20 / 60 · 4.0e+23/s |
| U3 | 3.3 / 20 / 60 · 2.2e+16/s | 3.3 / 20 / 60 · 2.2e+25/s | 3.3 / 20 / 60 · 3.6e+27/s | 3.3 / 20 / 60 · 5.8e+28/s | 3.3 / 20 / 60 · 2.9e+29/s | 3.3 / 20 / 60 · 1.1e+30/s |
| U4 | 3.3 / 20 / 60 · 9.0e+20/s | 3.3 / 20 / 60 · 2.1e+30/s | 3.3 / 20 / 60 · 1.1e+33/s | 3.3 / 20 / 60 · 4.5e+33/s | 3.3 / 20 / 60 · 3.1e+34/s | 3.3 / 20 / 60 · 6.5e+34/s |
| U5 | 3.3 / 20 / 60 · 9.6e+22/s | 3.3 / 20 / 60 · 1.2e+33/s | 3.3 / 20 / 60 · 1.4e+36/s | 3.3 / 20 / 60 · 3.3e+36/s | 3.3 / 20 / 60 · 6.7e+36/s | 3.3 / 20 / 60 · 1.4e+37/s |
| U6 | 3.3 / 20 / 60 · 2.2e+24/s | 3.3 / 20 / 60 · 5.5e+36/s | 3.3 / 20 / 60 · 2.5e+37/s | 3.3 / 20 / 60 · 5.1e+37/s | 3.3 / 20 / 60 · 1.1e+38/s | 3.3 / 20 / 60 · 2.3e+38/s |

## Other players and difficulties

| run | total h | stone shatters | hours per universe |
|---|---|---|---|
| legion-spread, casual (25% at the stone, 2 strikes/s) | 59.4 | U7 at 7.8 h | 6.6 / 8.6 / 8.5 / 7.8 / 8.5 / 11.4 / 7.8 |
| legion-spread on difficulty 1 | 57.2 | U6 at 11.2 h | 9.3 / 11.3 / 8.2 / 8.5 / 8.7 / 11.2 |
| legion-spread on difficulty 7 | 40.3 | U6 at 6.3 h | 4.9 / 6.3 / 7.2 / 7.6 / 8.0 / 6.3 |
| legion-spread, keen (60% at the stone, 6 strikes/s) | 49.2 | U6 at 6.9 h | 6.6 / 8.6 / 9.7 / 8.7 / 8.7 / 6.9 |
| might-focus, casual (25% at the stone, 2 strikes/s) | 56.9 | U7 at 5.5 h | 6.7 / 8.2 / 9.7 / 7.7 / 7.7 / 11.4 / 5.5 |
| might-focus, keen (60% at the stone, 6 strikes/s) | 51.5 | U6 at 9.7 h | 6.7 / 8.6 / 9.7 / 8.5 / 8.3 / 9.7 |

## Detail: one campaign (legion-spread, seed 1)

| U | hours | left by | Echoes | souls earned | stone | bosses | Path ranks m/l/c | Pacts | weapon tier, mean quality | damage/s | health | achievements |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 6.6 | rift | 3.4e3 | 3.1e22 | 1.8e-21% | 6 | 6/8/6 | idle, engine, foundry, tide | 5, 2.6 | 1.0e4 | 1.4e4 | 0 |
| 2 | 8.6 | rift | 7.2e5 | 7.0e30 | 4.3e-13% | 6 | 8/12/8 | idle, engine, foundry, tide | 5, 4.1 | 7.6e5 | 2.3e5 | 107 |
| 3 | 8.8 | rift | 8.8e7 | 3.4e37 | 2.6e-6% | 6 | 12/12/11 | idle, engine, foundry, tide | 7, 4.4 | 2.2e8 | 2.8e7 | 143 |
| 4 | 8.5 | rift | 9.5e8 | 8.3e41 | 5.7e-2% | 6 | 12/12/12 | idle, engine, foundry, tide | 7, 5.0 | 7.7e9 | 2.1e8 | 164 |
| 5 | 8.0 | rift | 2.3e9 | 6.1e43 | 4.1e0% | 6 | 12/12/12 | idle, engine, foundry, tide | 7, 5.4 | 5.6e10 | 1.4e9 | 174 |
| 6 | 11.4 | rift | 4.2e9 | 9.2e44 | 6.3e1% | 6 | 12/12/12 | idle, engine, foundry, tide | 7, 5.9 | 1.3e11 | 1.7e9 | 182 |
| 7 | 4.4 | win | 2.1e10 | 1.6e45 | shattered | 6 | 12/12/12 | idle, engine, foundry, tide | 7, 5.0 | 6.8e10 | 1.5e9 | 190 |

## Mister Hush

- While the cursed stone stands he takes no damage and heals 4% of his health a second.
- Once it has shattered he has 3.0e13 health on Normal. The bots' damage at that point would slay him in 123–447 s of uninterrupted hitting, and one of his slams takes 19–34% of their health, so the fight needs dodging.
- In universe 1 the bots deal 5.8e3–3.9e5 damage a second and have 8.5e3–2.8e5 health: one of his blows kills them, and they could not dent him even if the stone let them.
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
- Campaign time summed over all runs: 814 s.
