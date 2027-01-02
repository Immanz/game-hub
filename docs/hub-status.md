# Hub status

**Who:** Gujjar. What is finished and what is left in the hub and social part. Last updated on 2 January 2027.

**In short:** everything that does not need online matches is built and merged. Supabase is checked, and the app is ready to go online. The two-player battle waits for the match server.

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

## New tasks from the team plan (2 January 2027)

### 1. Supabase matches what the server saves: ✅ done

- The server saves to `matches` and `match_players`. Both tables exist with the right columns, and they are linked to `profiles`.
- There is no `match_results` table. An older version of the server used that name, with a catchphrase and placements. The server in `main` does not.
- Guest login, profiles, the safety rules and quick phrases passed on the real project.
- Presence (who is here) is not used from Supabase. The match server already knows who is in a room.
- Still open: a real save. Arain has to try it with the secret key.

### 2. Two-player test: ⚠️ works up to the match

| Step                                                               | Result                                     |
| ------------------------------------------------------------------ | ------------------------------------------ |
| Make a room and share the link                                     | ✅                                         |
| A new player opens the link, picks a name and lands in the room    | ✅                                         |
| Guest login and quick phrases                                      | ✅                                         |
| Both press Ready                                                   | ✅                                         |
| The battle opens for both players                                  | ❌ The match server does not start a match |
| The battle, result screen and **Play again**, against the computer | ✅                                         |
| Online result screen and rematch                                   | ❌ Waits for the online match              |

This was done with the finished build in two browser tabs.

### 3. Ready to go online: ✅ prepared, not online yet

- `apps/web/.env.example` lists the app's settings.
- The finished build works, and opens offline in Chrome with the server turned off.
- On a web address without a match server, rooms now say so instead of trying forever.
- The steps are in [Put the app online](go-online.md). They need Gujjar's own Cloudflare account.
- All hub work so far is merged into `main`.

## Left to do

| Task                                               | Waiting for                                           |
| -------------------------------------------------- | ----------------------------------------------------- |
| Make the Cloudflare project                        | Gujjar                                                |
| Open the online battle when both players are ready | The online match, and a way to connect the game to it |
| Online result screen and rematch                   | The same, and the team agreeing on the messages       |
| Pick the final design                              | Gujjar                                                |

## For Arain: the match code that went missing

The team plan says the turn engine is done, but it is not in `main`. It was built, and then replaced when `server/colyseus-bootstrap` was joined with `main`. Nothing is lost. It is still in the history:

```bash
git show 27465b1:apps/server/src/index.ts
```

It has a turn timer, a default move, reconnecting for 15 seconds, and saving the result. It cannot be copied back as it is, because it uses its own fighting rules and other message names:

| Old server (`BrawlRoom`)    | `main` and Furqan's battle screen                   |
| --------------------------- | --------------------------------------------------- |
| Room `brawl_room`           | Room `scrapfall`                                    |
| `turn_action`               | `lockIn`                                            |
| `turn_resolved`             | `turnResult`                                        |
| `match_finished`            | `matchOver`                                         |
| Its own rules in the server | The shared rules in `packages/shared/src/scrapfall` |

The quickest way: move the timer, default move, reconnecting and saving into `ScrapfallRoom`, and play each turn with the shared rules. Furqan's `mock.ts` already shows how a server plays a turn.

What we still have to agree on is in the [team check](team-check.md#to-agree-as-a-team).
