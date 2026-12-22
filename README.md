# Lantern Bay Kart Cup

[![make.fun bounty](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/chii66550-ship-it/best-kart-racer-game-20261222-1600/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/chii66550-ship-it/best-kart-racer-game-20261222-1600/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

A pseudo-3D kart racer set at dusk in Lantern Bay: a harbour grandstand,
a beach sweeper, pine-hill switchbacks and a lantern-lit town, all drawn
in code on a single canvas. Eight racers, three laps, item boxes, coins,
drifting mini-turbos — and a cup to win. Everything is original: the
karts, rivals, items, scenery and the synthesized soundtrack are generated
at runtime. No external assets, no network calls, plain static files.

## Features

- **Pseudo-3D segment road** with curves, hills, fog, a chequered start
  line and gantry, grandstands, billboards, palms, pines and glowing
  lantern trees — plus a parallax dusk sky, harbour skyline and sea.
- **8 racers** with names, colours and number plates; you start 8th on
  the grid behind a 3-2-1-GO countdown (hold ↑ for a rocket start).
- **Position, lap counter, lap times, best lap, race timer**, a live
  standings ticker, a track minimap with racer dots and a speedometer.
- **Items from ? boxes** with a roulette slot, weighted so racers at the
  back draw stronger comeback gear:
  - *Starfruit Turbo* — flame boost with widened field of view
  - *Bubble Torpedo* — homing bubble that spins out the kart ahead
  - *Ink Slick* — dropped puddle that spins whoever crosses it
  - *Pearl Shield* — bubble that blocks one hit
  - *Coin Magnet* — vacuums up nearby coins
- **Coins** scattered in arcs to collect, **drift mini-turbos** (hold a
  direction at speed, release to boost), off-road slowdown, kart bumps,
  spin-outs, and AI rivals who use items, dodge slicks and rubber-band
  just enough to keep the race honest.
- **Synthesized WebAudio**: engine hum that follows your speed, countdown
  beeps, pickups, boost whooshes, lap jingles, a finish fanfare and a
  breezy original music loop.
- **Title screen** with the full grid line-up, **results screen** with a
  podium, full standings, your time, best lap and coin haul.

## Controls

| Action | Keys |
| --- | --- |
| Accelerate / brake | ↑ / ↓ or W / S |
| Steer | ← / → or A / D |
| Use item | SPACE, Shift, or mouse click |
| Drift | hold ← / → at speed, release for a mini-turbo |
| Pause | P |
| Mute | M |
| Restart race | R |
| Start / race again | ENTER or click the button |

## How to run

Requires Node 22.18+ (for the tiny static server; the game itself is
plain HTML/JS and also works from any static host).

```sh
node serve.ts            # http://127.0.0.1:8080
node serve.ts --port 9000
```

Build the make.fun entry bundle (copies `game/` and `screenshots/` to the
output directory and writes `dossier.json`):

```sh
node main.ts                              # writes to /output
MAKEFUN_OUTPUT_DIR=/tmp/out node main.ts  # or a directory you choose
```

Deterministic screenshot staging is built in: open `/?shot=1` … `/?shot=4`
for the cover action shot, the starting grid, an item moment and the
finish podium, each rendered through the real game renderer.

## Screenshots

- `screenshots/1-cover.jpg` — lap 2, boosting toward an item-box row
- `screenshots/2-grid.jpg` — the starting grid under the gantry, countdown
- `screenshots/3-items.jpg` — bubble torpedo away, leader spinning, magnet on
- `screenshots/4-finish.jpg` — cup won: podium, standings and confetti

## Layout

```
game/index.html       page shell + canvas
game/src/config.js    constants, racer roster, item definitions
game/src/track.js     segment road, scenery placement, pickups, minimap
game/src/karts.js     procedural kart / item / coin artwork
game/src/render.js    sky, road, sprites, HUD, title & results screens
game/src/audio.js     synthesized engine, effects and music
game/src/main.js      state, physics, AI, items, input, shot staging
main.ts               entry build (dossier.json via vendor helper)
serve.ts              local static server for game/
vendor/makefun-game.ts  vendored make.fun dossier helper (unchanged)
```

## License

MIT — see [LICENSE](LICENSE).

Entered on [make.fun](https://make.fun/?ref=s50avpnd&utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
