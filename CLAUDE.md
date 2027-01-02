# This project

A multiplayer game app built by a team of three beginners. Explain things in plain words and say what each command does. Read `docs/PLAN.md` for the plan and the order we build things in.

## How it fits together

- `packages/shared`: game rules, the messages between phone and server, and the contract every game follows. No drawing and no network here.
- `apps/web/src/hub`: the hub (React, Vite, Tailwind): profiles, rooms, invite links, results. Owner: Gujjar. It opens games only through the contract.
- `apps/web/src/games/<name>`: what a game looks like. Exports one React component that takes `HubGameProps` from `packages/shared/src/contract.ts`. Scrapfall draws with Phaser 4. Owner: Furqan.
- `apps/server`: the match server (Colyseus 0.18, docs at https://docs.colyseus.io/llms.txt). Owner: Arain.
- `supabase/migrations`: database tables and who may read or change them. Owner: Gujjar. Add a new file for every change.

Node runs the TypeScript files directly, so import with the `.ts` ending and do not use enums, parameter properties or decorators.

## Rules

- Stay in the folders of the person you work for. Changing `packages/shared` or someone else's folder needs their OK, so say so first.
- Never put passwords or keys in this repository. It is public.
- Rules files have no hidden randomness, clock or browser code. The same state and moves must always give the same result.
- The match server decides what happened and who won. Never trust a result, health or position sent by a phone.
- A hidden choice must never reach another player before everyone has locked in. Do not put it in Colyseus room state, because everyone receives that.
- Changed a rule? Add a test. Changed a bot or weapon? Also run `pnpm balance 600 pro 2`. With two players, a fair bot wins about 50%.
- Before finishing, run `pnpm format`, `pnpm typecheck`, `pnpm test` and `pnpm build`, then try the change in the app at phone size.
- Every game must work on bad internet: small messages, moves that are safe to send twice, a held seat after a drop. Follow the checklist in `docs/bad-internet.md`.
- A design (pictures, letters, colors, explosions) is listed in `apps/web/src/looks.ts`. Give a changed picture a new file name, because phones keep the old one.
- Use exact package versions, and commit `pnpm-lock.yaml`. This project uses pnpm, not npm.
- Use our own names, art and sounds. Do not copy Plato, UNO, Pokémon or BattleBots, and do not use the name "Brawl Bots".
- The app is for ages 13 and up. Players talk with quick phrases, not typed chat.
- Work on a branch and open a pull request. Do not push to `main`.
- Call the team Gujjar, Furqan and Arain everywhere. Title a pull request `[Name] Part: what changed` and follow `.github/PULL_REQUEST_TEMPLATE.md`, also when you open it with `gh`.
