# Add a game

A game is one React component. The hub opens it through the contract in `packages/shared/src/contract.ts`, called `HubGameProps`.

## What the hub gives your game

| Prop        | What it is                                                                     |
| ----------- | ------------------------------------------------------------------------------ |
| `roomId`    | An id for this match.                                                          |
| `players`   | A list of players with `id`, `name` and `kind` (`me`, `online` or `computer`). |
| `settings`  | Whatever your game needs. You choose its type.                                 |
| `onGameEnd` | Call it once when the match is over.                                           |
| `onLeave`   | Call it when the player wants to go back.                                      |

`onGameEnd` takes `{ matchId, winnerIds, rounds }`. In online matches it only tells the hub to change screens. The match server decides and saves who won.

## Steps

1. Put the rules in `packages/shared/src/<name>`. No drawing, no network, no clock and no hidden randomness. Tell the team first, because this folder belongs to everyone.
2. Add an export for the rules in `packages/shared/package.json`, like the `./scrapfall` line.
3. Add tests in `packages/shared/test`.
4. Create `apps/web/src/games/<name>/index.tsx` with a default export:

   ```tsx
   import type { HubGameProps } from '@game-hub/shared';

   export type MySettings = { seed: number };

   export default function MyGame({ players, onLeave }: HubGameProps<MySettings>) {
     return (
       <div>
         <p>{players.map((player) => player.name).join(' and ')}</p>
         <button onClick={onLeave}>Leave</button>
       </div>
     );
   }
   ```

5. Connect it to the hub. There is no game list yet, so this is done by hand:
   - `apps/web/src/hub/router.ts`: add a route.
   - `apps/web/src/hub/App.tsx`: show a screen for that route.
   - `apps/web/src/hub/HomeScreen.tsx`: add a card.
   - Load the game with `lazy()`, as `apps/web/src/hub/PracticeScreen.tsx` does.
6. Go through the [bad internet checklist](bad-internet.md).

Use your own names, art and sounds.

## Online play

Rooms are Scrapfall-only today. `apps/server/src/app.config.ts` defines one room, and the room screen is written for Scrapfall. An online version of another game needs its own server room and lobby work.

## Example to read

`apps/web/src/games/scrapfall/index.tsx` is the component. `apps/web/src/hub/PracticeScreen.tsx` shows how the hub starts it and receives the result.
