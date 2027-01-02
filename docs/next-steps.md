# Next steps for Arain and Furqan

**From:** Gujjar, 2 January 2027

## Where we are

- The app is live: https://game-hub.cmjfrdfn45.workers.dev. Every merge into `main` updates it.
- Guest login, profiles and battles against the computer work there.
- The online match is in `main`. Two players can play a whole match and a rematch, tested in Chrome on one computer.
- Friends cannot play each other over the internet yet. The match server has to be online first.

## First, both of you

Get the newest code before you change anything:

```bash
git switch main
git pull
pnpm install
```

Then make a new branch for your work.

**The names in the team doc are old.** Use the names in the code:

| Team doc                 | Our code                             |
| ------------------------ | ------------------------------------ |
| `brawl_room`             | `scrapfall`                          |
| `turn_action`            | `lockIn`                             |
| `turn_resolved`          | `turnResult`                         |
| `match_finished`         | `matchOver`                          |
| `match_results` table    | `matches` and `match_players` tables |
| `games/brawlbots` folder | `games/scrapfall` folder             |

There are no `action_locked` and `action_rejected` messages. All messages are in `packages/shared/src/messages.ts`, and [how an online match works](online-match.md) explains them.

---

## Arain: the match server

Your turn engine was not in `main`. It was replaced when your branch was joined with `main`. It is still in the history (`git show 27465b1:apps/server/src/index.ts`). I built the online match from your ideas: the turn timer, the default move, coming back after a drop, and saving once. Change anything you want.

### 1. Check the code

- [ ] Read `apps/server/src/rooms/ScrapfallRoom.ts`, `match.ts` and `apps/server/src/supabase.ts`
- [ ] Run `pnpm test`. All 89 tests should pass
- [ ] Run `pnpm dev:server` and open http://localhost:2567/health. It should say `{"ok":true}`

### 2. Put the server online

Railway, Fly.io or DigitalOcean all fit. Use these settings:

| Setting                     | Value                                      |
| --------------------------- | ------------------------------------------ |
| Folder                      | The top of the project, not `apps/server`  |
| Install                     | `pnpm install --frozen-lockfile`           |
| Build                       | Nothing to build                           |
| Start                       | `pnpm --filter @game-hub/server start`     |
| Health check                | `/health`                                  |
| Node                        | 24                                         |
| `PORT`                      | Most hosts set this by themselves          |
| `SUPABASE_URL`              | `https://zsahsefaargnlokfqeaj.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | The **secret** key from Supabase           |

- [ ] Run only **one** copy of the server. Rooms live in its memory, so a second copy would not know them
- [ ] Turn off sleeping when nobody plays, if the host does that
- [ ] Open the server's address with `/health` at the end and check that it answers
- [ ] Send Gujjar the address. It goes into Cloudflare as `VITE_COLYSEUS_URL`

**The secret key can change everything in our database.** Type it only into the host's settings. Never put it in the code, on GitHub or in WhatsApp. It is in Gujjar's Supabase project, so sort out together who enters it.

### 3. Check that wins are saved

This was only tested with a pretend database.

- [ ] Play a whole match with two players who have different guest logins, for example on two phones
- [ ] Look in Supabase: one new row in `matches`, two in `match_players`, and the right winner

### Good to know

- A draw already works. Both players are winners then.
- If the server restarts, the matches being played are lost. Nobody gets a false win.

---

## Furqan: the battle screen

I changed your battle screen so that online matches work. Change anything you want.

### 1. Check the code

- [ ] Look at `battle.ts`, `index.tsx` and `scene.ts` in `apps/web/src/games/scrapfall`
- [ ] Play against the computer. It should feel the same as before
- [ ] Your pretend server should still work: `pnpm dev`, then `/scrapfall?mock=1`

What is new:

- The second player also sees their own bot as **You**, first and in their own color.
- The screen can start in the middle of a match, with the right time left.
- If time ran out on the server, the turn plays straight away.

### 2. Test on real phones

Run `pnpm dev` and `pnpm dev:server` on one computer. Open the **Network** address that `pnpm dev` shows on two phones on the same Wi-Fi. One player presses **Invite a friend** and sends the link to the other.

- [ ] iPhone with Safari
- [ ] Android with Chrome
- [ ] Aiming by dragging, the power and the dotted line
- [ ] Sound, and whether the texts are easy to read
- [ ] Let the time run out without choosing a move
- [ ] Fall out of the arena, and check that it says you are out
- [ ] Turn Wi-Fi off for 10 seconds during a match, then on again
- [ ] Lock the phone during a turn, then open it again
- [ ] Open the page again during a match

### 3. Known problem

- [ ] On a phone held sideways, the arena is very small

---

## All three together

- [ ] Play a full match on phones, each on different internet, once the server is online
- [ ] Invite friends to test the game
- [ ] Update the names in the team doc

If you change `packages/shared`, tell the others first. Both the server and the app depend on it.
