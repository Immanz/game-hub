# Game Hub (working name)

One app with many multiplayer games. The first game is **Scrapfall**: two bots, one crumbling arena. Both players pick a move in secret, then both moves happen at the same time.

![Two painted robots on a rooftop at sunset](docs/images/truck-home.webp)

| Truck art rooftops                       | The drowned glasshouse                   |
| ---------------------------------------- | ---------------------------------------- |
| ![Battle](docs/images/truck-battle.webp) | ![Battle](docs/images/glass-battle.webp) |
| **Cardboard theatre**                    | **Shipbreakers**                         |
| ![Battle](docs/images/card-battle.webp)  | ![Battle](docs/images/ink-battle.webp)   |

These are four designs of the same game. [See them all](docs/designs.md).

**Works now:** a full Scrapfall battle against the computer (also without internet), guest profiles, and rooms you can share with a link.
**Next:** online matches between two phones. See [the plan](docs/PLAN.md).
**Read more:** [all documents](docs/README.md), [how it works](docs/how-it-works.md), [bad internet](docs/bad-internet.md) and [how to add a game](docs/add-a-game.md).

Built with TypeScript, React, Vite, Tailwind, Phaser and Colyseus.

## Set up your computer (once)

1. Install [Node.js](https://nodejs.org) (the LTS version, 22.18 or newer) and [Git](https://git-scm.com/downloads). Then turn on pnpm, which installs the project's parts. On a Mac, put `sudo` in front if it says "permission denied":

   ```bash
   corepack enable
   ```

2. Accept the GitHub invite.
3. Tell Git who you are, **with an email that is linked to your GitHub account**. Otherwise your work will not show on your profile. GitHub gives you a private one under Settings, Emails.

   ```bash
   git config --global user.name "your-github-username"
   git config --global user.email "your-private-github-email"
   ```

4. Download the project and install its parts:

   ```bash
   git clone https://github.com/Immanz/game-hub.git
   cd game-hub
   pnpm install
   ```

## Run it

| Command           | What it does                                                       |
| ----------------- | ------------------------------------------------------------------ |
| `pnpm dev`        | Opens the app at http://localhost:5173                             |
| `pnpm dev:server` | Starts the match server (check it at http://localhost:2567/health) |
| `pnpm test`       | Checks the game rules and the match server                         |
| `pnpm typecheck`  | Finds mistakes in the code without running it                      |
| `pnpm balance`    | Plays 600 automatic battles and shows how often each bot wins      |
| `pnpm format`     | Tidies the code                                                    |

For rooms and invite links you need both `pnpm dev` and `pnpm dev:server`, in two terminals.

To play on your phone, connect it to the same Wi-Fi as your computer, run `pnpm dev` and open the "Network" address it shows.

## Work together without breaking things

1. Start from the newest version: `git switch main`, then `git pull`, then `pnpm install`.
2. Make your own branch: `git switch -c my-change`.
3. Ask Claude Code for your change, and try it.
4. Ask Claude Code to "commit, push and open a pull request". Do this from your own computer and GitHub account, so the work counts as yours.
5. When the check is green, merge it.

Two people should not change the same folder at the same time.

## The team: who owns what

| Person | GitHub                                                  | Job              | Folder                         | Branch names |
| ------ | ------------------------------------------------------- | ---------------- | ------------------------------ | ------------ |
| Gujjar | [Immanz](https://github.com/Immanz)                     | Hub and social   | `apps/web/src/hub`, `supabase` | `hub/...`    |
| Furqan | [furqan-droid-oss](https://github.com/furqan-droid-oss) | Scrapfall's look | `apps/web/src/games/scrapfall` | `game/...`   |
| Arain  | [Ahmed-Fayyaz01](https://github.com/Ahmed-Fayyaz01)     | Match server     | `apps/server/src`              | `server/...` |

We use these three names in every document and pull request.

`packages/shared` holds the game rules and the messages between phones and the server. It belongs to everyone, so tell the others before you change it.

The plan is in [docs/PLAN.md](docs/PLAN.md). The first version, built with Expo, is saved under the tag `expo-version`.
