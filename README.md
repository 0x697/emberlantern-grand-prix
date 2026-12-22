# Emberlantern Grand Prix — 3 Tracks, 8 Karts, 6 Items, 1 Flame Gate

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/0x697/emberlantern-grand-prix/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/0x697/emberlantern-grand-prix/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

A complete original kart racer that plays offline in a desktop browser.
Drift through bends to charge sparks and fill your Flame meter, then spend a
full Flame to open the lantern shortcut gate on every track. You start last;
items favour the back of the pack, so the comeback is always on.

## Play

```sh
node serve.ts          # then open http://localhost:8080
```

Pick a track (Lantern Market, Riverbend Docks, Ember Rim) and race 3 laps
against 7 AI karts. WASD or arrows drive, SHIFT or SPACE drifts (release for
a boost), E or click uses your item, P pauses, M mutes, R restarts.

Items: Ember Boost, Bubble Shield, Star Lantern, Seeker Lantern, Ink Puddle,
Gust Horn. Lantern tokens and drift boosts fill Flame; at 100 the shortcut
gate opens for you and only you.

## Structure

- `game/src/tracks.js` — three spline tracks, geometry, shortcut gates
- `game/src/karts.js` — eight racers, grid, AI racing lines
- `game/src/physics.js` — drift physics, progress, laps, collisions
- `game/src/items.js` — six comeback items, boxes, tokens, projectiles
- `game/src/render.js` — world, karts and effects, all drawn in code
- `game/src/hud.js` — lap counter, standings, minimap, Flame meter, menus
- `game/src/audio.js` — synthesised engine, music and cues (no audio files)
- `game/src/shots.js` — deterministic screenshot scenes
- `test/logic.test.mjs` — headless race simulation and rules tests
