# Balance report

Wall-clock time of this `npm run balance` run: **1 min 37 s** (21 campaigns spread over 6 test files that Vitest runs in parallel; the hard limit is 10 minutes, and each file times out at 10 minutes).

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

- **Hours to a win-capable state** (stone shattered and a way to beat Mister Hush in hand): median **58.5 h** over 12 campaigns (6 strategies × 2 seeds), range 48.9–61.9 h.
- **The stone shatters** in universe 6–7; 4 of 12 campaigns break it in universe 6, 4.2–9.2 h into that universe (its hunt lasts about 11.4 h).
- **Every strategy is viable**: the furthest strategy average is +16% from the median (target ±25%).
- **Mister Hush cannot be beaten in universe 1**: the Soulstone never breaks there (while it stands he takes no damage), and even if he could be hurt the strongest universe-1 bot would need 1.8e4 hours of uninterrupted hitting.
- **Order matters**: keeping the Paths in step instead of one at a time changes first-universe souls by +1.2 / -0.6 / -1.0 orders of magnitude (might / legion / craft) but only -5% / -3% / +1% on the whole campaign; buying the Echo tree in a poor order changes the whole campaign by +3% / +24% / +9%.

## Hours per universe, per strategy (seed 1)

| strategy | U1 | U2 | U3 | U4 | U5 | U6 | U7 | stone shatters | win-capable at | route | Hush: slay s / hit % |
|---|---|---|---|---|---|---|---|---|---|---|---|
| craft-focus | 6.7 | 8.6 | 9.5 | 8.7 | 8.7 | 11.4 | 5.7★ | U7 at 5.7 h | 59.3 h | slay | 131 / 26 |
| craft-spread | 6.6 | 8.6 | 9.7 | 8.7 | 8.8 | 11.4 | 5.6★ | U7 at 5.6 h | 59.4 h | banish | 168 / 20 |
| legion-focus | 6.7 | 8.8 | 9.3 | 8.5 | 8.5 | 9.2★ |  | U6 at 9.2 h | 51.1 h | banish | 179 / 24 |
| legion-spread | 6.6 | 8.6 | 7.8 | 8.7 | 8.0 | 9.1★ |  | U6 at 9.1 h | 48.9 h | banish | 237 / 31 |
| might-focus | 6.7 | 8.3 | 9.0 | 8.5 | 8.5 | 11.4 | 8.5★ | U7 at 8.5 h | 61.0 h | banish | 306 / 24 |
| might-spread | 6.6 | 8.6 | 9.5 | 8.0 | 8.5 | 11.4 | 5.7★ | U7 at 5.7 h | 58.4 h | banish | 192 / 23 |

★ the universe where Mister Hush was beaten (hours until the win); t: left by tearing a way out (no Rift Gate yet).

Mean hours of the universes the bots left (every main campaign): U1 6.7 h · U2 8.6 h · U3 9.3 h · U4 8.5 h · U5 8.4 h · U6 11.4 h.

## Strategies against each other (both seeds)

| strategy | total h (mean) | vs median | stone shatters | souls earned in U1 | U1 hours to 1e20 stone damage |
|---|---|---|---|---|---|
| craft-focus | 58.5 | 0% | U7, U7 | 2.6e22 | 3.1 |
| craft-spread | 59.3 | +1% | U7, U7 | 2.8e21 | 4.7 |
| legion-focus | 50.6 | -13% | U6, U6 | 2.9e23 | 2.6 |
| legion-spread | 48.9 | -16% | U6, U6 | 6.7e22 | 3.4 |
| might-focus | 61.5 | +5% | U7, U7 | 1.9e21 | 3.5 |
| might-spread | 58.5 | +0% | U7, U7 | 3.1e22 | 3.5 |

## How much order changes things

**Path order.** "focus" buys the main Path first (the others only once it is well ahead); "spread" keeps the three in
step, the main one a little ahead. Every rank, in whichever Path, makes the next one ×10 dearer.

| lean | U1 souls, focus → spread | U1 hours to 1e20 stone damage, focus → spread | whole campaign, focus → spread |
|---|---|---|---|
| might | 1.9e21 → 3.1e22 (+1.2 orders) | 3.5 → 3.5 (0%) | 61.5 → 58.5 h (-5%) |
| legion | 2.9e23 → 6.7e22 (-0.6 orders) | 2.6 → 3.4 (+29%) | 50.6 → 48.9 h (-3%) |
| craft | 2.6e22 → 2.8e21 (-1.0 orders) | 3.1 → 4.7 (+51%) | 58.5 → 59.3 h (+1%) |

**Echo tree order.** The spread bots again, but buying Echo Chamber (more Echoes) and Soul Memory late and the combat
nodes first:

| strategy | good order | poor order | difference |
|---|---|---|---|
| craft-spread | 59.4 h (stone U7) | 61.0 h (stone U7) | +3% |
| legion-spread | 48.9 h (stone U6) | 60.4 h (stone U7) | +24% |
| might-spread | 58.4 h (stone U7) | 63.5 h (stone U7) | +9% |

Within a universe the order changes a great deal. Over a whole campaign the Echo tree pulls every build toward the
same end point, so the Path order alone moves the finish by only a few percent; a poor Echo order can cost a universe.

## What gear costs, in minutes of income

A sword of each land at the moment that land first opens (its boss before it beaten; the first land two minutes in),
in minutes of the auto-breakers' income right then: that land / the next / two ahead. Median over every main campaign.
Prices are the larger of the listed price × 2 and 1 / 4 / 20 / 60 minutes of income (older land / own / next / two ahead, then ×3 a land).

| universe | land 1 | land 2 | land 3 | land 4 | land 5 | land 6 |
|---|---|---|---|---|---|---|
| U1 | 3.5 / 49 / 34 h | 0.9 / 20 / 121 | 0.5 / 20 / 73 | 0.1 / 20 / 60 | 0.0 / 20 / 60 | 0.0 / 20 / 60 |
| U2 | 0.0 / 20 / 60 | 0.0 / 20 / 60 | 0.0 / 20 / 60 | 0.0 / 20 / 60 | 0.0 / 20 / 60 | 0.0 / 20 / 60 |
| U3 | 0.0 / 20 / 60 | 0.0 / 20 / 60 | 0.0 / 20 / 60 | 0.0 / 20 / 60 | 0.0 / 20 / 60 | 0.0 / 20 / 60 |
| U4 | 0.0 / 20 / 60 | 0.0 / 20 / 60 | 0.0 / 20 / 60 | 0.0 / 20 / 60 | 0.0 / 20 / 60 | 0.0 / 20 / 60 |
| U5 | 0.0 / 20 / 60 | 0.0 / 20 / 60 | 0.0 / 20 / 60 | 0.0 / 20 / 60 | 0.0 / 20 / 60 | 0.0 / 20 / 60 |
| U6 | 0.0 / 20 / 60 | 0.0 / 20 / 60 | 0.0 / 20 / 60 | 0.0 / 20 / 60 | 0.0 / 20 / 60 | 0.0 / 20 / 60 |

## Other players and difficulties

| run | total h | stone shatters | hours per universe |
|---|---|---|---|
| legion-spread, casual (25% at the stone, 2 strikes/s) | 58.9 | U7 at 7.7 h | 6.6 / 8.6 / 8.2 / 7.8 / 8.5 / 11.4 / 7.7 |
| legion-spread on difficulty 1 | 57.4 | U6 at 11.9 h | 9.3 / 10.0 / 9.3 / 8.3 / 8.5 / 11.9 |
| legion-spread on difficulty 7 | 40.8 | U6 at 6.7 h | 4.9 / 6.3 / 7.2 / 7.6 / 8.0 / 6.7 |
| legion-spread, keen (60% at the stone, 6 strikes/s) | 47.7 | U6 at 6.6 h | 6.7 / 8.6 / 9.0 / 8.3 / 8.5 / 6.6 |
| might-focus, casual (25% at the stone, 2 strikes/s) | 69.6 | U8 at 5.4 h | 6.7 / 8.2 / 9.7 / 8.3 / 8.5 / 11.4 / 11.4 / 5.4 |
| might-focus, keen (60% at the stone, 6 strikes/s) | 57.9 | U7 at 4.5 h | 6.7 / 8.4 / 9.7 / 8.5 / 8.7 / 11.4 / 4.5 |

## Detail: one campaign (legion-spread, seed 1)

| U | hours | left by | Echoes | souls earned | stone | bosses | Path ranks m/l/c | Pacts | weapon tier, mean quality | damage/s | health | achievements |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 6.6 | rift | 3.8e3 | 5.4e22 | 3.5e-21% | 6 | 6/8/6 | idle, engine, foundry, tide | 5, 2.6 | 2.6e4 | 2.1e4 | 0 |
| 2 | 8.6 | rift | 9.0e5 | 2.0e31 | 1.3e-12% | 6 | 8/12/8 | idle, engine, foundry, tide | 5, 3.7 | 8.9e5 | 8.1e5 | 108 |
| 3 | 7.8 | rift | 1.1e8 | 9.9e37 | 9.9e-6% | 6 | 12/12/11 | tithe, engine, foundry, tide | 7, 5.0 | 4.5e8 | 2.4e7 | 144 |
| 4 | 8.7 | rift | 9.9e8 | 1.0e42 | 6.8e-2% | 6 | 12/12/12 | idle, engine, foundry, tide | 7, 5.6 | 1.2e10 | 2.6e8 | 166 |
| 5 | 8.0 | rift | 2.8e9 | 1.5e44 | 9.3e0% | 6 | 12/12/12 | idle, engine, foundry, tide | 7, 5.4 | 4.1e10 | 5.2e8 | 177 |
| 6 | 9.1 | win | 2.1e10 | 1.6e45 | shattered | 6 | 12/12/12 | idle, engine, foundry, tide | 7, 5.7 | 1.1e11 | 1.7e9 | 183 |

## Mister Hush

- While the cursed stone stands he takes no damage and heals 4% of his health a second.
- Once it has shattered he has 3.0e13 health on Normal. The bots' damage at that point would slay him in 131–400 s of uninterrupted hitting, and one of his slams takes 20–31% of their health, so the fight needs dodging.
- In universe 1 the bots deal 9.4e3–4.1e5 damage a second and have 1.2e4–1.9e5 health: one of his blows kills them, and they could not dent him even if the stone let them.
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
- Campaign time summed over all runs: 513 s.
