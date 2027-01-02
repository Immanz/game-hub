# How an online match works

**Who:** suggested by Gujjar, built on Arain's turn engine and Furqan's battle screen. Arain checks the server part, Furqan the game part.

## The story of a match

1. Both players press **Ready**. The server makes the match and sends each phone `matchStart`.
2. Each phone sends its secret move with `lockIn`. The server tells nobody that move yet.
3. When both have chosen, the server plays the turn with the shared rules and sends both phones the same `turnResult`.
4. Each phone plays the turn, then copies the server's battle exactly.
5. Steps 2 to 4 repeat until somebody is out. Then the server sends `matchOver`.
6. **Play again** is the same as **Ready**. When both press it, a new match starts in the same room.

The exact messages are in [messages.ts](../packages/shared/src/messages.ts).

## When something goes wrong

| What happens                         | What the game does                                                              |
| ------------------------------------ | ------------------------------------------------------------------------------- |
| A player does not choose             | The server plays the default move when the 30 seconds and a little extra are up |
| A message arrives twice or late      | It is ignored                                                                   |
| The internet drops                   | The seat is kept for 60 seconds, and a move that got lost is sent again         |
| A phone missed a turn                | It sees that turn, or jumps to the current round when time is already running   |
| The page is opened again             | The player lands back in the match                                              |
| A player leaves, or is away too long | The other player wins                                                           |
| A phone sends nonsense               | It is ignored. The server checks every move and its cooldown                    |

## Saving who won

Each phone proves its guest login to the server with `login`. The server asks Supabase if that is real, and never trusts an id from a phone. A match is saved only when both players have proved who they are. Playing works without it.

## What the team has to say yes to

These five points were open in the [team check](team-check.md#to-agree-as-a-team). This is how they are built now. Everything can still change.

1. **Seat number:** `matchStart.seat`.
2. **Time left:** `matchStart.secondsLeft`, also after coming back.
3. **Connection:** the hub passes `online` in the game's settings, with a `link` to send moves and get results.
4. **Rematch:** no extra message. Pressing **Ready** again is enough.
5. **Ids:** the match id is a UUID made by the server. The player ids come from the checked guest login.

## Where the code is

| Part                                                    | Files                                                                               | Who    |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------- | ------ |
| Messages                                                | `packages/shared/src/messages.ts`                                                   | All    |
| Match, timer, held seats, saving                        | `apps/server/src/rooms/match.ts`, `ScrapfallRoom.ts`, `apps/server/src/supabase.ts` | Arain  |
| Battle screen for both seats                            | `apps/web/src/games/scrapfall`                                                      | Furqan |
| Room, lost messages, result screen and rematch          | `apps/web/src/hub/match.ts`, `lobby.ts`, `OnlineBattle.tsx`                         | Gujjar |
| Tests with whole matches on slow and broken connections | `apps/server/test/online.test.ts`                                                   | All    |

## Not done yet

- Trying it on two real phones
- Saving a real match, which needs the secret Supabase key on the server
- Putting the match server online
- If the match server restarts, the matches being played are lost
