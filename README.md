# EMBER GP

[![Bounty](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![Rank](https://make.fun/badge/best-racing-game-20261202-2000/forfito10/best-racing-game-01/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![Reward](https://make.fun/badge/best-racing-game-20261202-2000/forfito10/best-racing-game-01/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

A top-down 2D circuit racer that runs entirely offline in a desktop browser —
no network requests, no libraries, just static files under `game/`. Five cars,
three laps, one finish line that means something.

## The game

Pick a track and a car, wait for the lights, and race three laps against four
rivals who drive the same physics you do. Corners reward braking early: carry
too much speed in and the tail steps out — hold the handbrake and you drift
through on smoke and skid marks, but the clock keeps running. Run wide onto
the grass and you crawl; kiss the wall and you scrape sparks and speed.

**Tracks**

- **Ember Loop** — a twisty volcanic circuit: a hairpin, an S-curve and a long
  back straight where late braking wins.
- **Dune Sweep** — a fast desert bowl of big sweepers: carry your speed through
  the corner or lose the lap.

**Cars** (each a different silhouette and a different handling deal)

- **Comet S** — balanced: quick everywhere, forgiving in the hairpin.
- **Viper X** — fastest on the straights, loose at the limit: brake early.
- **Badger G** — grippy and planted: carries speed through the sweepers.

**Rivals** — Kestrel (fast and tidy), Mole (slow in, fast out), Heron (darty on
the straights) and Fox (the one to beat). Each runs its own racing line and
pace, with a gentle rubber band so the field stays close for the whole race.

## What you see while racing

- **LAP 2/3** lap counter, **1st–5th** position, **km/h** speed readout with a
  speed bar, race clock and best lap — all in a top bar and the corners, never
  over the road.
- A position tower with gaps, a live minimap of the circuit, and a checkered
  start/finish line the whole race is built around.
- A 3-2-1-GO light sequence, drift smoke, skid marks, wall-scrape sparks,
  speed lines at full throttle, and a results screen with finishing positions,
  total times and best laps.

## Controls

| Input | Does |
| --- | --- |
| ↑ / W, ↓ / S | Accelerate, brake / reverse |
| ← / →, A / D | Steer |
| Space | Handbrake — drift |
| Mouse | Pick track and car, press START RACE |
| Enter | Start the race from the menu |
| Esc | Pause / resume |
| R | Restart the race |
| M | Back to the menu (from results / pause) |

## Layout

```
main.ts            hands the entry in: copies game/ + screenshots/ to /output
                   and writes /output/dossier.json
serve.ts           tiny static server for local play (`node serve.ts`)
vendor/            makefun-game.ts, the kit's dossier library, unchanged
game/
  index.html       the page (canvas + status line, nothing else)
  src/
    config.js      every tunable number
    random.js      seeded RNG for reproducible shots
    tracks.js      the two circuits (Catmull-Rom splines) + track geometry
    cars.js        the cars: handling, silhouettes, drawing
    physics.js     the driving model, walls, laps and checkpoints
    ai.js          the rival drivers (racing line, corner speeds, rubber band)
    particles.js   drift smoke, wall sparks, skid marks
    input.js       keyboard + mouse
    render.js      track, cars, HUD, minimap, menu, lights, results
    shots.js       deterministic screenshot scenes (?shot=cover|start|finish|drift)
    main.js        state machine, game loop, wiring
screenshots/      1-cover.jpg · 2-start.jpg · 3-finish.jpg · 4-drift.jpg
```

## Play it

```sh
node serve.ts          # serves game/ at http://localhost:8080
```

Or open `game/index.html` from any static server. Screenshots are reproducible
from the game itself: `http://localhost:8080/?shot=cover&seed=1` (and `start`,
`finish`, `drift`).

## Verify the hand-in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # writes out/dossier.json
```

## License

MIT — see `LICENSE`.
