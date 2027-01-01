# Game Hub (working name)

One app with many multiplayer games, for iPhone and Android.

## Set up your computer (once)

1. Install [Node.js](https://nodejs.org) (the LTS version) and [Git](https://git-scm.com/downloads).
2. Accept the GitHub invite, then download the project and install its parts:

   ```bash
   git clone <the address from the green Code button on GitHub>
   cd game-hub
   npm install
   ```
3. Install **Expo Go** on your phone from the App Store or Google Play.

## Run the app

```bash
npm start
```

Scan the code with your iPhone camera, or from inside Expo Go on Android. Your phone and computer must be on the same Wi-Fi. Press `w` to open it in a browser instead.

## Work together without breaking things

1. Start from the newest version: `git switch main`, then `git pull`.
2. Make your own copy to work in (a "branch"): `git switch -c my-change`.
3. Ask Claude Code for your change, and try it on your phone.
4. Ask Claude Code to "commit, push and open a pull request".
5. Someone else looks at it, then merges it.

Two people should not change the same game at the same time.

## Where things are

| Folder | What it holds |
|---|---|
| `games/` | The games. Each one has its rules, drawing and screens |
| `src/app/` | The app's screens |
| `src/games/catalog.ts` | The list of games on the home screen |
| `tests/` | Automatic checks of the game rules (`npm test`) |
| `scripts/` | Helpers, such as the fairness simulators |
| `docs/PLAN.md` | What we are building, in order |
