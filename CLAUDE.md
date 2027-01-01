@AGENTS.md

# This project

A multiplayer game app built by a team of three. Explain things in plain words and say what each command does. Read `docs/PLAN.md` for the plan.

- Never put passwords or keys in this repository.
- Every game keeps its rules in a file with no drawing, no network and no hidden randomness (`games/scrapfall/sim.js`, `games/lockstep/rules.js`). The same state and moves must always give the same result, because an online server will run these files as the referee.
- Players' hidden choices must never be sent to other players before everyone has chosen.
- Do not edit `src/games/bundles/`. Edit `games/<name>/`, then run `npm run games`.
- Changed a rule? Add a test and run `npm test`. Changed a bot or weapon? Also run `node scripts/balance-scrapfall.js 400 pro` and keep every bot near 25%.
- Before finishing: `npm test` and `npm run typecheck`, then try the change in the app.
- Use our own names, art and sounds. Do not copy Plato, UNO, Pokémon or BattleBots.
- The app is for ages 13 and up.
- Work on a branch and open a pull request. Do not push to `main`.
