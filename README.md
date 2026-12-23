[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/galianmurphy/chili-circuit/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/galianmurphy/chili-circuit/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

# Chili Circuit

Entry for the make.fun bounty "Make the best kart racer game"
(best-kart-racer-game-20261222-1600).

An original top-down kart racer in plain static files (`game/index.html`
+ `game/game.js`, no libraries, no network requests). You start last on
an 8-kart grid and race 3 laps of a chili-pepper circuit against 7
rival karts, with a lap counter, live position, minimap, and item boxes
that hand out a chili boost or a soap-bubble slick to drop behind you.

- Drive: arrow keys or WASD
- Use item: Space (or click)
- Pause: P · Restart: R · Mute: M

Play locally with `node serve.ts`, then open http://localhost:8080.
`main.ts` (Node 22, standard library only) hands the entry in: it copies
`game/` and `screenshots/` to `/output` and writes `dossier.json` with
the vendored make.fun library.

MIT licensed.
