# Game status

**Who:** Furqan. What is finished and what is left in Scrapfall's game client. Last updated on 2 January 2027.

**In short:** the battle screen can now play a turn result that comes from a server. It was tried with a pretend server, because the real one does not send results yet.

## Done on 2 January 2027

| Task                     | What works                                                                                 | Where       |
| ------------------------ | ------------------------------------------------------------------------------------------ | ----------- |
| Mock match server        | Answers after 400 ms with both moves and the battle after them. Only runs in development   | `mock.ts`   |
| Playing a server's turn  | The phone sends its move, plays the turn, then copies the server's battle exactly          | `battle.ts` |
| Repeated or late results | A result that arrives twice, or for an old round, is ignored                               | `battle.ts` |
| Ground from the server   | The ground is painted again if the server's craters are different                          | `scene.ts`  |
| A way to open the mock   | `/scrapfall?mock=1`, or `/scrapfall?mock=drift` to make the server disagree with the phone | `index.tsx` |

The files are in `apps/web/src/games/scrapfall`. The work is on the branch `game/mock-turn-result`.

The arena, bots, aiming, shots and practice battles were there before today.

### What was tested

- Format, type check, all 26 tests and the build.
- Whole battles played by a script: practice, the mock, and the mock that disagrees. The phone matched the server after every turn.
- One turn in a browser at phone size, with the mock that disagrees.

Not tested on a real phone. The script was temporary, so the project has no permanent test for this yet.

## Left to do

| Task                                            | Waiting for                                         |
| ----------------------------------------------- | --------------------------------------------------- |
| Merge the mock turn result                      | The pull request                                    |
| Show the battle correctly for the second player | The team agreeing on a seat number                  |
| Send a move again when no answer arrives        | The real connection to the match server             |
| Play against the real match server              | Arain's online match, and how the hub passes it on  |
| A permanent test for server turns               | Gujjar's OK, because it would go in `apps/web/test` |
| Try it on a real phone                          | Nobody                                              |

## To agree as a team

These change `packages/shared`, so all three of us need to say yes first.

- **Seat number:** `matchStart` should say whether you are bot 0 or bot 1.
- **Time left:** the phone needs to know when the turn ends, also after it reconnects.
- **Online connection:** `HubGameProps` needs a way for a game to send a move and receive a result.
