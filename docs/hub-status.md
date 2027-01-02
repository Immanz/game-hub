# Hub status

**Who:** Gujjar. What is finished and what is left in the hub and social part. Last updated on 2 January 2027.

**In short:** two players can play a whole online match and start a rematch on one computer. Next: real phones, and putting it online. How it works: [online match](online-match.md).

## Completed

| Task                        | What works                                                                   | Where                                    |
| --------------------------- | ---------------------------------------------------------------------------- | ---------------------------------------- |
| Guest login                 | Players get a guest account without an email or password                     | `apps/web/src/hub/supabase.ts`           |
| Profile                     | Nickname and ready-made picture, saved on the device and in Supabase         | `ProfileScreen.tsx`, `profile.ts`        |
| Database                    | Tables for profiles, matches and players in a match, with safety rules       | `supabase/migrations`                    |
| Rooms and invites           | Invite link, two seats, bot choice, Ready button                             | `RoomScreen.tsx`, `lobby.ts`, `rooms.ts` |
| Dropped internet in a room  | The phone gets its seat back within 60 seconds                               | `lobby.ts`                               |
| Online battle               | Opens for both players, and keeps going after lost messages or a page reload | `OnlineBattle.tsx`, `match.ts`           |
| Quick phrases and emotes    | Ready-made messages between the players in a room                            | `Phrases.tsx`, `phrases.ts`              |
| After-match screen          | Result and **Play again**, against the computer and online                   | `ResultCard.tsx`                         |
| Opening a game from the hub | Works against the computer and online                                        | `PracticeScreen.tsx`, `OnlineBattle.tsx` |
| Phone app (PWA)             | Phone layout, and opening without internet after the first visit             | `apps/web/vite.config.ts`                |
| Designs                     | Four to choose from ([pictures](designs.md))                                 | `apps/web/src/looks.ts`                  |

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

### 2. Two-player test: ✅ works, still to try on real phones

| Step                                                               | Result            |
| ------------------------------------------------------------------ | ----------------- |
| Make a room and share the link                                     | ✅                |
| A new player opens the link, picks a name and lands in the room    | ✅                |
| Guest login and quick phrases                                      | ✅                |
| Both press Ready                                                   | ✅                |
| The battle opens for both players                                  | ✅                |
| The battle, result screen and **Play again**, against the computer | ✅                |
| Online result screen and rematch                                   | ✅                |
| One player opens the page again during the match                   | ✅                |
| One player leaves during the match                                 | ✅ The other wins |

Done in Chrome with two separate players, one with an upright screen and one sideways. They played 16 rounds and started a rematch.

### 3. Ready to go online: ✅ prepared, not online yet

- `apps/web/.env.example` lists the app's settings.
- The finished build works, and opens offline in Chrome with the server turned off.
- On a web address without a match server, rooms now say so instead of trying forever.
- The steps are in [Put the app online](go-online.md). They need Gujjar's own Cloudflare account.
- All hub work so far is merged into `main`.

## Left to do

| Task                        | Waiting for                                    |
| --------------------------- | ---------------------------------------------- |
| Make the Cloudflare project | Gujjar                                         |
| Play on two real phones     | Gujjar and a friend                            |
| Save a real match           | The secret key on the match server, from Arain |
| Play over the internet      | Arain's server being online                    |
| Pick the final design       | Gujjar                                         |

## For Arain: your turn engine

The team plan says the turn engine is done, but it was not in `main`. It was replaced when `server/colyseus-bootstrap` was joined with `main`. It is still in the history:

```bash
git show 27465b1:apps/server/src/index.ts
```

The new server match uses its ideas: the turn timer, the default move, coming back after a drop, and saving once. It uses the shared fighting rules and the message names in `main`. Please check it, and change what you want.
