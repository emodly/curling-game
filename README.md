# Hammerfall Frostlines ❄🥌

[![make.fun](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/emodly/curling-game/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/emodly/curling-game/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)

**HAMMERFALL FROSTLINES: every throw carves a glowing groove the next
stone can ride or shatter — 3 arenas, 8 stones and 8 frostlines an end,
hog-line & free-guard rules, sweeping physics, simulation-search AI.**

- **❄ Frostlines (the twist)** — every throw carves one glowing groove
  into the ice: **8 throws carve 8 frostlines an end**. A later stone
  riding a groove is steered along it with far less friction and almost
  no curl — and the groove **shatters behind it**, so each line carries
  exactly one ride, for either team. Lay a line to the button and ride
  it in, steal the AI's line, or shatter theirs before they use it.
  Toggleable off for classic ice.
- **3 arenas** — Aurora, Classic and Midnight sheets, switchable mid-match
- **8 stones an end** — 4 per side, hammer throws last, 1/3/5/8-end matches
- **Real rules** — hog line, free-guard zone, blank ends keep the hammer
- **Sweeping physics** — friction, late curl, elastic collisions with spin
  transfer; sweep to carry a draw in or drag a takeout through
- **Simulation-search AI** — 3 difficulties; it simulates draws, guards and
  takeouts on a cloned sheet and plays the best-scoring shot
- **Named shots** — guard, draw and takeout, with a live house report and
  end-by-end scorecard
- Synthesized WebAudio sound, zero dependencies, zero network requests,
  mouse + keyboard + touch

Built for the make.fun
[best curling game](https://make.fun/bounty/best-curling-game-20261228-2125)
bounty. Pure static files — no build step.

![Riding a frostline groove toward the house, the groove shattering behind the stone](screenshots/01-action.jpg)

## How to play

You (red stones) play against the AI (yellow stones) over a match of ends
(1, 3, 5 or 8 — your choice). Each side throws 4 stones per end, alternating.
The team with the **hammer** throws last.

- **❄ Frostlines** — your throw carves a glowing groove (red for you,
  yellow for the AI). Aim a later stone into a live groove and it rides:
  steered along the line, sliding much farther, curl mostly gone — while
  the groove cracks apart behind it. One ride per line, and the AI's
  simulation-search plans rides (and steals) too. The **Frostlines**
  control switches the twist off for classic curling.
- **Throw** — press near your stone, drag upward to set direction and power,
  then release. A dotted line previews the stone's path, including its curl,
  and the power meter fills as you drag.
- **Curl** — choose **Left / Straight / Right** before throwing. The stone
  bends sideways as it slows down, just like on real ice, so aim off-line and
  let it curl in.
- **Sweep** — while a stone is sliding, scrub your mouse or finger quickly
  over the ice, hold the **HOLD TO SWEEP** button, or hold `Space`. Sweeping
  reduces friction, so the stone travels farther and curls less, and the
  broom trail shows on the ice. Use it to carry a draw into the house — or to
  drag a takeout through.
- **Keyboard** — `←`/`→` adjust aim, `↑`/`↓` adjust power, `Enter` throws,
  hold `Space` to sweep.
- **Scoring** — when all stones are thrown, only the team with the stone
  closest to the button (centre of the house) scores: one point for each of
  its stones that is closer than the opponent's best stone. Stones that leave
  the sheet or pass the back line are removed. The scoring team gives up the
  hammer for the next end; a blank end keeps the hammer where it is.

Strategy tips: put a **guard** in front of the house to protect a counting
stone, **draw** around guards with curl, and use **takeouts** (extra power,
aimed straight at the target) to remove the AI's best stone.

## Features

- ❄ Frostline grooves: carved by every throw, ridden once then shattered;
  groove steering + reduced friction in the same physics the AI simulates
- Ice physics: friction, speed-dependent curl, elastic stone-on-stone
  collisions with spin transfer, out-of-play removal
- Sweeping with a visible brush trail and ice spray particles
- Simulation-search AI (3 difficulties): simulates 9+ candidate draws,
  guards and takeouts per throw and plays the best-scoring shot
- 3 switchable arenas (Aurora / Classic / Midnight)
- Multi-end matches with hammer rules, a live scoreboard showing the end,
  hammer and score, stones-remaining indicators, counting-stone highlights
- Synthesized sound (WebAudio): sliding ice, collisions, sweeping, scoring
  chimes — no audio files
- Hand-drawn ice: pebble texture, house rings, hog/back/tee lines, granite
  stones with rotating handles, shadows, trails, impact particles
- Responsive layout: scoreboard beside the sheet on desktop, stacked on
  mobile; retina-crisp canvas; touch and mouse input

## Run it

```bash
node serve.ts
# open http://localhost:8080
```

`serve.ts` serves the `game/` folder. Any static server works too — point it
at `game/` and open `game/index.html`. Demo scenes (handy for screenshots):
append `?scene=aim`, `?scene=action`, `?scene=house`, or `?scene=score`
(add `&arena=classic` or `&arena=midnight` for the other sheets).

## Repository layout

| Path | Purpose |
| --- | --- |
| `game/index.html` | Page structure and HUD |
| `game/styles.css` | Layout and styling |
| `game/core.js` | Sheet constants, match state, DOM handles |
| `game/physics.js` | Frostline grooves, friction, late curl, collisions, hog/free-guard rules, scoring |
| `game/ai.js` | Simulation-based AI: tries draws, guards and takeouts, plays the best |
| `game/render.js` | Canvas rendering: ice, stones, aim line, brush trail |
| `game/audio.js` | Synthesized sound, no audio files |
| `game/game.js` | Match flow, scorecard, input, main loop |
| `main.ts` | Hands the entry in: copies `game/` and `screenshots/` to the output and writes `dossier.json` |
| `vendor/makefun-game.ts` | The make.fun kit's dossier library, unchanged |
| `serve.ts` | Local static server for `game/` |
| `screenshots/` | Screenshots of the game |
| `LICENSE` | MIT license |

## Screenshots

| Riding the Frostline | Aiming | The house | End result |
| --- | --- | --- | --- |
| ![Action](screenshots/01-action.jpg) | ![Aim](screenshots/02-aim.jpg) | ![House](screenshots/03-house.jpg) | ![Score](screenshots/04-score.jpg) |
