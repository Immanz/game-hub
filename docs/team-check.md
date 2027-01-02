# Team check

**Who:** Gujjar, with Claude Code. Everyone's part was tested alone and joined together on 2 January 2027.

**In short:** the three parts fit together without clashes, and all 34 tests pass. Two players still cannot play each other online, because the match server does not run a match yet. Pull request 5 needed a few fixes. They are ready in pull request 9, for Arain to accept.

## What was checked

| Person | Work                                         | Where it is                                                                         |
| ------ | -------------------------------------------- | ----------------------------------------------------------------------------------- |
| Gujjar | Hub, rooms, login, quick phrases             | In `main` (`95de0d7`)                                                               |
| Furqan | Battle screen that can play a server's turns | In `main`, from pull request 6                                                      |
| Arain  | Saving match results                         | [Pull request 5](https://github.com/Immanz/game-hub/pull/5), not merged (`0577e00`) |

## Results for each part

| Part                  | Result                                    | How it was checked                                                                                                                               |
| --------------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Gujjar: hub           | ✅ Works                                  | 16 tests, 5 of them against the real match server. Two players joined a room in the browser, sent a phrase, pressed Ready and left.              |
| Furqan: game          | ✅ Works                                  | 16 whole battles (118 turns) against the pretend server. The phone matched the server after every turn. One turn was also played in the browser. |
| Arain: room server    | ✅ Works for the lobby                    | Its tests pass, and the hub uses it for rooms.                                                                                                   |
| Arain: saving results | ✅ Works with the fixes in pull request 9 | 4 new tests against a pretend Supabase. Not tried with the real one.                                                                             |

## Do the parts fit together?

| Between                   | Result                       | Why                                                                                                                                                                            |
| ------------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Hub and match server      | ✅ Yes                       | Joining, bot choice, Ready and leaving work.                                                                                                                                   |
| Hub and game              | ✅ Yes, against the computer | The hub opens the battle and shows the result.                                                                                                                                 |
| Hub and Supabase          | ✅ Yes                       | Guest login, profiles and phrases work on the real project.                                                                                                                    |
| All three joined          | ✅ Yes                       | Pull request 5 joins `main` with no clash. Tests, types, format and build pass.                                                                                                |
| Game and match server     | ❌ Not yet                   | When both players are ready, the server does not start a match. If a phone sends its move (`lockIn`), the server disconnects that phone, because it does not know the message. |
| Match server and Supabase | ❌ Not yet                   | Nothing uses the saving code, and the ids do not fit. See "Ids" below.                                                                                                         |
| Pull request 2 and `main` | ❌ Clash                     | Its battle ideas change the same files as Furqan's merged work.                                                                                                                |

## What to fix

### Arain

Four of the five problems in pull request 5 are fixed in [pull request 9](https://github.com/Immanz/game-hub/pull/9), which goes into Arain's branch:

| Problem                                                                             | Fixed?                                                    |
| ----------------------------------------------------------------------------------- | --------------------------------------------------------- |
| Extra `tsconfig` files could make a code editor show 65 errors that are not real    | ✅ Removed                                                |
| Example Supabase values made the server think saving was turned on                  | ✅ Left empty                                             |
| Without internet, `persistMatchResult` threw an error                               | ✅ It gives `false`, also after 10 seconds with no answer |
| A half-saved match could not be saved again                                         | ✅ Saving again finishes the job                          |
| The commits are made by "Your Name", so they do not count on Arain's GitHub profile | ❌ Only Arain can fix this                                |

What Arain does, in this order:

1. Merge pull request 9 into the branch.
2. Set the right name and email in Git, then correct the author of the old commits.
3. Merge pull request 5 into `main`.

Next is the online match: send `matchStart`, handle `lockIn`, then send `turnResult` and `matchOver`.

### Furqan

Nothing is broken. Still to do, as listed in the [game status](game-status.md):

1. Show the battle correctly for the second player. The screen always treats the first bot as yours.
2. Send a move again when no answer arrives. Today the battle would wait forever.

### Gujjar

1. Open the online battle from the room when the match starts, and show the result.
2. Online rematch.
3. Ask Furqan and Arain what to keep from pull request 2.

## To agree as a team

**Update, 2 January 2027:** all five are built as a suggestion. See [how an online match works](online-match.md#what-the-team-has-to-say-yes-to).

These change `packages/shared`, so all three of us need to say yes first. Agree before the online match is built.

1. **Seat number:** `matchStart` says which bot is yours.
2. **Time left:** the phone knows when the turn ends, also after it reconnects.
3. **Connection:** the hub gives the game a way to send moves and receive results.
4. **Rematch:** a `rematch` message from each phone.
5. **Ids:** our database needs a Supabase player id and a match id in the same long format (a UUID). The server only has short Colyseus ids today. So the phone has to prove its guest login when it joins, and the server has to make a new id for each match.

## Not checked

- Real phones, for the newest changes. Rooms and phrases were tried on phones before them.
- Saving a match in the real Supabase project. That needs the secret key, which only the match server may have.
- A whole online match, because it does not exist yet.
- The Supabase safety rules were tested earlier and have not changed since.
