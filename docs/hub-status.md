# Hub status

**Who:** Gujjar. What is finished and what is left in the hub and social part. Last updated on 2 January 2027.

**In short:** everything that does not need online matches is built and merged into `main`. The biggest piece left is connecting rooms to online matches, with a rematch. It waits for the match server.

## Completed

| Task                        | What works                                                             | Where                                    |
| --------------------------- | ---------------------------------------------------------------------- | ---------------------------------------- |
| Guest login                 | Players get a guest account without an email or password               | `apps/web/src/hub/supabase.ts`           |
| Profile                     | Nickname and ready-made picture, saved on the device and in Supabase   | `ProfileScreen.tsx`, `profile.ts`        |
| Database                    | Tables for profiles, matches and players in a match, with safety rules | `supabase/migrations`                    |
| Rooms and invites           | Invite link, two seats, bot choice, Ready button                       | `RoomScreen.tsx`, `lobby.ts`, `rooms.ts` |
| Dropped internet in a room  | The phone joins again by itself, if the seat is still free             | `lobby.ts`                               |
| Quick phrases and emotes    | Ready-made messages between the players in a room                      | `Phrases.tsx`, `phrases.ts`              |
| After-match screen          | Result and **Play again**, for games against the computer              | `ResultCard.tsx`, `PracticeScreen.tsx`   |
| Opening a game from the hub | Works for games against the computer                                   | `PracticeScreen.tsx`                     |
| Phone app (PWA)             | Phone layout, and opening without internet after the first visit       | `apps/web/vite.config.ts`                |
| Designs                     | Four to choose from ([pictures](designs.md))                           | `apps/web/src/looks.ts`                  |

Files without a folder are in `apps/web/src/hub`.

### What was tested

- Guest login, profiles, the safety rules and quick phrases, on the real Supabase project.
- Rooms and quick phrases on real phones, on home Wi-Fi.
- Joining, getting ready and coming back after a drop, on a slow test connection.

## Left to do

| Task                                                                        | Waiting for                                                   |
| --------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Start the online match when both players are ready                          | Arain's online match, and Furqan's battle screen accepting it |
| Show the after-match screen for online matches                              | The same                                                      |
| Online rematch: **Play again**, "Waiting for your friend", then a new match | Online matches, and the team agreeing on the messages         |
| Pick one design and remove the other three                                  | Gujjar                                                        |
| Test opening without internet on a real phone                               | The app being on a real web address                           |

Nobody has this one yet: putting the app and the server online.

## What the hub needs from the match server

The message types are in `packages/shared/src/messages.ts`.

1. When both players are ready, send `matchStart`. Today the server only stores who is ready.
2. Handle `lockIn`, and send `turnResult` and `matchOver`.
3. Hold a dropped player's seat for a while. Today the seat is free as soon as the connection drops. Gujjar's [pull request 2](https://github.com/Immanz/game-hub/pull/2) has an idea for this.
4. Keep the room open after `matchOver`, so the players can have a rematch.

## To agree as a team

These change `packages/shared`, so all three of us need to say yes first.

- **Rematch:** the phone sends `rematch`. When both players have sent it, the server sends `matchStart` again.
- **Saving results:** the server does not know which Supabase account a player has. The phone has to send proof of its guest login when it joins, and the server has to check it.
