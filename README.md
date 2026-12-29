# Curling Clash 🥌

A polished, original browser curling game. Pure static site — no build step,
no dependencies, no external assets. Works on desktop and mobile, and can be
hosted as-is on GitHub Pages (or any static host).

![Aiming a throw](screenshots/01-aim.png)

## How to play

You (red stones) play against the AI (yellow stones) over a match of ends
(1, 3, 5 or 8 — your choice). Each side throws 4 stones per end, alternating.
The team with the **hammer** throws last.

- **Throw** — press near your stone, drag upward to set direction and power,
  then release. A dotted line previews the stone's path, including its curl,
  and the power meter on the right fills as you drag.
- **Curl** — choose **Left / Straight / Right** before throwing. The stone
  bends sideways as it slows down, just like on real ice, so aim off-line and
  let it curl in.
- **Sweep** — while a stone is sliding, scrub your mouse or finger quickly
  over the ice, hold the **HOLD TO SWEEP** button, or hold `Space`. Sweeping
  reduces friction, so the stone travels farther and curls less. Use it to
  carry a draw into the house — or to drag a takeout through.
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

- Ice physics: friction, speed-dependent curl, elastic stone-on-stone
  collisions with spin transfer, out-of-play removal
- Sweeping with visible broom effect and ice spray particles
- AI opponent with three difficulties that draws, guards, and takes out
  counting stones
- Multi-end matches with hammer rules, live scoreboard, stones-remaining
  indicators, and counting-stone highlights
- Synthesized sound (WebAudio): sliding ice, collisions, sweeping, scoring
  chimes — no audio files
- Hand-drawn ice: pebble texture, house rings, hog/back/tee lines, granite
  stones with rotating handles, shadows, trails, impact particles
- Responsive, retina-crisp canvas; touch and mouse input

## Run it

Any static server works, for example:

```bash
cd curling-game
python3 -m http.server 8000
# open http://localhost:8000
```

Or just open `index.html` in a browser. To publish on GitHub Pages, push this
folder to a repository and enable Pages for the branch/folder — no build
configuration needed.

Demo scenes (handy for screenshots): append `?scene=aim`, `?scene=action`,
`?scene=house`, or `?scene=score` to the URL.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Page structure and HUD |
| `styles.css` | Layout and styling |
| `game.js` | Game logic, physics, AI, rendering, sound |
| `screenshots/` | Gameplay screenshots |

## Screenshots

| Aiming | Sweeping | The house | End result |
| --- | --- | --- | --- |
| ![Aim](screenshots/01-aim.png) | ![Action](screenshots/02-action.png) | ![House](screenshots/03-house.png) | ![Score](screenshots/04-score.png) |
