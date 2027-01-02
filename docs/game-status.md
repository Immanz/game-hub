# Game status

**Who:** Furqan. What is finished and what is left in Scrapfall's game client. Last updated on 2 January 2027.

**In short:** the battle screen plays online matches from both seats. It still has to be tried on real phones.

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

Not tested on a real phone.

## Suggested by Gujjar, for Furqan to check

Built so that online matches could be tried. Please change what you want.

- The second player sees their own bot as **You**, first and in their own color.
- The screen can start in the middle of a match, with the right time left.
- A turn that the server already played is shown straight away, for example after the phone slept.
- Lasting tests are in `apps/web/test/battle.test.ts`.

## Left to do

| Task                                                          | Waiting for |
| ------------------------------------------------------------- | ----------- |
| Check the changes above                                       | Furqan      |
| Try it on a real phone                                        | Nobody      |
| A bigger arena on a phone held sideways. It is very small now | Nobody      |
