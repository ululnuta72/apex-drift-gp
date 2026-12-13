# Apex Drift GP

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/ululnuta72/apex-drift-gp/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/ululnuta72/apex-drift-gp/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

A pseudo-3D browser racing game: three laps against five rival cars on a
closed circuit with sweepers, hairpins and crests. Everything — art, sound
and the track — is generated in code, so the game plays offline from its
static files with no build step.

## Play

Serve the `game/` folder with any static HTTP server, or run:

```
node serve.ts
```

then open http://localhost:8080.

- Arrow keys or WASD: steer, accelerate, brake
- Space or Shift: nitro (clean driving refills the meter)
- Mouse: hold the left or right half of the screen to steer that way
- P or Esc: pause

## Layout

- `game/` — the game itself (`index.html` plus ES modules under `src/`)
- `main.ts` — hand-in program: copies `game/` and `screenshots/` to the
  output directory and writes the dossier summary
- `screenshots/` — renders of the game taken through its `?shot=` scenes
  (see `shots.json`); each scene plays the real simulation with an autopilot

Licensed under the MIT License.

## Screenshots

![Apex Drift GP — Race](screenshots/1-race.jpg)

![Apex Drift GP — Title](screenshots/2-title.jpg)

![Apex Drift GP — Battle](screenshots/3-battle.jpg)

![Apex Drift GP — Finish](screenshots/4-finish.jpg)
