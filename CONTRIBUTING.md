# How to contribute

Set up your computer first, using the steps in the [README](README.md).

## 1. Start from the newest version

```bash
git switch main
git pull
pnpm install
```

## 2. Make a branch

Do not work on `main`. The start of the branch name says which area it is:

| Start     | Area           | Example             |
| --------- | -------------- | ------------------- |
| `hub/`    | Hub and social | `hub/quick-phrases` |
| `game/`   | Game client    | `game/new-sounds`   |
| `server/` | Match server   | `server/turn-timer` |

```bash
git switch -c hub/quick-phrases
```

Stay in your own folders. The [README](README.md#the-team-who-owns-what) lists who owns what. Ask before you change `packages/shared` or someone else's folder.

## 3. Check your change

```bash
pnpm format
pnpm typecheck
pnpm test
pnpm build
```

If you changed a bot or a weapon, also run `pnpm balance 600 pro 2`. If you changed a rule, add a test.

Then run `pnpm dev` and try the change at phone size. For rooms, also run `pnpm dev:server` in a second terminal.

## 4. Commit from your own account

Commit from your own computer with your own GitHub email, so the work is credited to you.

```bash
git config user.name
git config user.email
```

These two commands show who Git thinks you are. The email must be linked to your GitHub account.

## 5. Open a pull request

```bash
git add <files you changed>
git commit -m "Say what changed"
git push -u origin hub/quick-phrases
```

Then open a pull request on GitHub and fill in the template. Every pull request looks the same, so anyone can see who did what:

- **Title:** `[Your name] Part: what changed`, such as `[Gujjar] Hub: add quick phrases`. The parts are Hub, Game, Server, Docs and Setup.
- **Top lines:** who made it, which part it is, and whose answer it needs.
- **Names:** always Gujjar, Furqan and Arain.

GitHub runs the checks for you. Merge when the check is green.

## Never commit keys

This repository is public. Never commit passwords, secret keys or `.env` files. `.env.example` shows which settings exist, with no real values. If a key is pushed by mistake, make a new key right away. Deleting the file is not enough, because Git keeps history.
