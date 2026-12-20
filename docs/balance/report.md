# Balance report

Wall-clock time of this `npm run balance` run: **0 min 41 s** (21 campaigns spread over 6 test files that Vitest runs in parallel; the hard limit is 10 minutes, and each file times out at 10 minutes).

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

- **Hours to a win-capable state** (stone shattered and a way to beat the King in hand): median **57.6 h** over 12 campaigns (6 strategies × 2 seeds), range 49.0–58.7 h.
- **The stone shatters** in universe 6–7; 5 of 12 campaigns break it in universe 6, 4.0–8.9 h into that universe (its hunt lasts about 11.4 h).
- **Every strategy is viable**: the furthest strategy average is +15% from the median (target ±25%).
- **The King cannot be beaten in universe 1**: the Soulstone never breaks there (while it stands he takes no damage), and even if he could be hurt the strongest universe-1 bot would need 3.8e4 hours of uninterrupted hitting.
- **Order matters**: keeping the Paths in step instead of one at a time changes first-universe souls by +0.3 / -0.0 / +1.1 orders of magnitude (might / legion / craft) but only +0% / +0% / +7% on the whole campaign; buying the Echo tree in a poor order changes the whole campaign by +5% / +23% / +9%.

## Hours per universe, per strategy (seed 1)

| strategy | U1 | U2 | U3 | U4 | U5 | U6 | U7 | stone shatters | win-capable at | route | King: slay s / hit % |
|---|---|---|---|---|---|---|---|---|---|---|---|
| craft-focus | 6.5 | 7.5 | 9.1 | 10.3 | 9.0 | 9.0 | 5.7★ | U7 at 5.7 h | 57.1 h | slay | 106 / 25 |
| craft-spread | 6.6 | 8.1 | 9.6 | 9.2 | 9.0 | 11.4 | 4.2★ | U7 at 4.2 h | 58.0 h | banish | 160 / 15 |
| legion-focus | 6.7 | 8.6 | 9.7 | 9.0 | 8.8 | 6.2★ |  | U6 at 6.2 h | 49.1 h | banish | 206 / 36 |
| legion-spread | 6.7 | 8.6 | 9.5 | 9.3 | 9.0 | 6.0★ |  | U6 at 6.0 h | 49.2 h | banish | 197 / 27 |
| might-focus | 6.7 | 8.3 | 9.7 | 8.8 | 9.0 | 11.4 | 4.4★ | U7 at 4.4 h | 58.4 h | banish | 141 / 25 |
| might-spread | 6.6 | 8.6 | 9.7 | 9.0 | 9.0 | 11.4 | 4.0★ | U7 at 4.0 h | 58.4 h | slay | 126 / 22 |

★ the universe where the King was beaten (hours until the win); t: left by tearing a way out (no Rift Gate yet).

Mean hours of the universes the bots left (every main campaign): U1 6.6 h · U2 8.3 h · U3 9.6 h · U4 9.2 h · U5 9.0 h · U6 11.1 h.

## Strategies against each other (both seeds)

| strategy | total h (mean) | vs median | stone shatters | souls earned in U1 | U1 hours to 1e20 stone damage |
|---|---|---|---|---|---|
| craft-focus | 54.2 | -6% | U7, U6 | 1.7e19 | not reached |
| craft-spread | 58.1 | +1% | U7, U7 | 4.2e17 | not reached |
| legion-focus | 49.0 | -15% | U6, U6 | 1.1e22 | 3.5 |
| legion-spread | 49.2 | -15% | U6, U6 | 9.5e21 | 5.2 |
| might-focus | 58.5 | +2% | U7, U7 | 6.6e21 | 4.0 |
| might-spread | 58.5 | +2% | U7, U7 | 6.7e21 | 5.2 |

## How much order changes things

**Path order.** "focus" buys the main Path first (the others only once it is well ahead); "spread" keeps the three in
step, the main one a little ahead. Every rank, in whichever Path, makes the next one ×10 dearer.

| lean | U1 souls, focus → spread | U1 hours to 1e20 stone damage, focus → spread | whole campaign, focus → spread |
|---|---|---|---|
| might | 6.6e21 → 6.7e21 (+0.3 orders) | 4.0 → 5.2 (+31%) | 58.5 → 58.5 h (+0%) |
| legion | 1.1e22 → 9.5e21 (-0.0 orders) | 3.5 → 5.2 (+48%) | 49.0 → 49.2 h (+0%) |
| craft | 1.7e19 → 4.2e17 (+1.1 orders) | – → – (–) | 54.2 → 58.1 h (+7%) |

**Echo tree order.** The spread bots again, but buying Echo Chamber (more Echoes) and Soul Memory late and the combat
nodes first:

| strategy | good order | poor order | difference |
|---|---|---|---|
| craft-spread | 58.0 h (stone U7) | 61.2 h (stone U7) | +5% |
| legion-spread | 49.2 h (stone U6) | 60.5 h (stone U7) | +23% |
| might-spread | 58.4 h (stone U7) | 63.5 h (stone U7) | +9% |

Within a universe the order changes a great deal. Over a whole campaign the Echo tree pulls every build toward the
same end point, so the Path order alone moves the finish by only a few percent; a poor Echo order can cost a universe.

## What gear costs, in minutes of income

A sword of each land at the moment that land first opens (its boss before it beaten; the first land two minutes in),
in minutes of the auto-breakers' income right then: that land / the next / two ahead. Median over every main campaign.
Prices are the larger of the listed price × 2 and 1 / 4 / 20 / 60 minutes of income (older land / own / next / two ahead, then ×3 a land).

| universe | land 1 | land 2 | land 3 | land 4 | land 5 | land 6 |
|---|---|---|---|---|---|---|
| U1 | 4.0 / 33 / 22 h | 4.0 / 20 / 85 | 4.0 / 20 / 131 | 4.0 / 20 / 60 | 4.0 / 20 / 60 | 4.0 / 20 / 60 |
| U2 | 4.0 / 20 / 60 | 4.0 / 20 / 60 | 4.0 / 20 / 60 | 4.0 / 20 / 60 | 4.0 / 20 / 60 | 4.0 / 20 / 60 |
| U3 | 4.0 / 20 / 60 | 4.0 / 20 / 60 | 4.0 / 20 / 60 | 4.0 / 20 / 60 | 4.0 / 20 / 60 | 4.0 / 20 / 60 |
| U4 | 4.0 / 20 / 60 | 4.0 / 20 / 60 | 4.0 / 20 / 60 | 4.0 / 20 / 60 | 4.0 / 20 / 60 | 4.0 / 20 / 60 |
| U5 | 4.0 / 20 / 60 | 4.0 / 20 / 60 | 4.0 / 20 / 60 | 4.0 / 20 / 60 | 4.0 / 20 / 60 | 4.0 / 20 / 60 |
| U6 | 4.0 / 20 / 60 | 4.0 / 20 / 60 | 4.0 / 20 / 60 | 4.0 / 20 / 60 | 4.0 / 20 / 60 | 4.0 / 20 / 60 |

## Other players and difficulties

| run | total h | stone shatters | hours per universe |
|---|---|---|---|
| legion-spread, casual (25% at the stone, 2 strikes/s) | 60.2 | U7 at 5.8 h | 6.7 / 8.3 / 9.6 / 9.3 / 9.0 / 11.4 / 5.8 |
| legion-spread on difficulty 1 | 55.2 | U6 at 7.0 h | 9.2 / 10.3 / 10.5 / 9.0 / 9.0 / 7.0 |
| legion-spread on difficulty 7 | 40.6 | U6 at 6.9 h | 4.9 / 6.0 / 7.1 / 7.6 / 8.0 / 6.9 |
| legion-spread, keen (60% at the stone, 6 strikes/s) | 47.6 | U6 at 4.7 h | 6.6 / 8.6 / 9.7 / 9.0 / 9.0 / 4.7 |
| might-focus, casual (25% at the stone, 2 strikes/s) | 63.0 | U7 at 8.7 h | 6.6 / 8.6 / 9.7 / 9.0 / 9.0 / 11.4 / 8.7 |
| might-focus, keen (60% at the stone, 6 strikes/s) | 49.3 | U6 at 6.4 h | 6.7 / 8.6 / 9.7 / 9.0 / 8.8 / 6.4 |

## Detail: one campaign (legion-spread, seed 1)

| U | hours | left by | Echoes | souls earned | stone | bosses | Path ranks m/l/c | Pacts | weapon tier, mean quality | damage/s | health | achievements |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 6.7 | rift | 2.6e3 | 8.0e21 | 8.0e-22% | 6 | 6/8/5 | idle, engine, foundry, tide | 5, 1.6 | 9.1e3 | 1.1e4 | 0 |
| 2 | 8.6 | rift | 5.5e5 | 2.0e30 | 2.0e-13% | 6 | 8/11/8 | idle, engine, foundry, tide | 5, 3.0 | 4.1e5 | 4.5e5 | 104 |
| 3 | 9.5 | rift | 8.5e7 | 2.9e37 | 2.9e-6% | 6 | 12/12/11 | idle, engine, foundry, tide | 7, 5.4 | 6.2e8 | 3.0e7 | 143 |
| 4 | 9.3 | rift | 1.1e9 | 1.3e42 | 1.3e-1% | 6 | 12/12/12 | idle, engine, foundry, tide | 7, 5.4 | 1.0e10 | 2.2e8 | 166 |
| 5 | 9.0 | rift | 3.0e9 | 2.1e44 | 2.1e1% | 6 | 12/12/12 | idle, engine, foundry, tide | 7, 6.3 | 6.9e10 | 1.1e9 | 177 |
| 6 | 6.0 | win | 1.9e10 | 1.0e45 | shattered | 6 | 12/12/12 | idle, engine, foundry, tide | 7, 5.0 | 1.3e11 | 1.8e9 | 184 |

## The Hollow King

- While the cursed stone stands he takes no damage and heals 4% of his health a second.
- Once it has shattered he has 3.0e13 health on Normal. The bots' damage at that point would slay him in 84–265 s of uninterrupted hitting, and one of his slams takes 15–39% of their health, so the fight needs dodging.
- In universe 1 the bots deal 1.0e2–1.9e5 damage a second and have 2.3e3–1.8e5 health: one of his blows kills them, and they could not dent him even if the stone let them.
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
- Campaign time summed over all runs: 208 s.
