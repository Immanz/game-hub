# Bad internet

**Team rule: every game must play well on slow or dropping internet.**

## Why turn-based play suits this

- A player has time to choose, so a short delay does not decide who wins.
- A turn needs very little data: each phone sends a choice, and the server sends back one result.
- The phone can animate the whole turn by itself. It does not need a stream of positions while things move.
- After a drop, the phone only needs the latest state to continue.

## Checklist for a new game

A game passes when every box can be ticked for its online mode.

- [ ] Messages are small. Send choices and state, not pictures, sounds or animation frames.
- [ ] Each turn produces one result message. No constant position updates.
- [ ] A move is safe to send twice. The server counts it once, using the round number.
- [ ] The server holds your seat while you reconnect.
- [ ] If time runs out, the server plays a default move, so the match goes on.
- [ ] The app opens offline.
- [ ] Status messages say what is happening: connecting, waiting, reconnecting or failed.
- [ ] Tested with about 400 ms of delay.
- [ ] Tested by cutting the connection during a turn, then restoring it.

## Where Scrapfall stands

Online matches are not built yet, so Scrapfall does not pass the whole list. The room before the match does its part.

| Item                  | Today                                                                                  |
| --------------------- | -------------------------------------------------------------------------------------- |
| Small messages        | Done for the room. Match messages are written as types only.                           |
| One result per turn   | Planned. `turnResult` is defined in `packages/shared/src/messages.ts`.                 |
| Safe to send twice    | Done for the room. For turns, `lockIn` already carries a round number.                 |
| Seat held             | Planned on the server. Today the app joins again by itself, if the seat is still free. |
| Default move          | Planned on the server. `DEFAULT_CHOICE` and `TURN_SECONDS` (30) are defined.           |
| Opens offline         | Done. After the first visit, practice battles work with no internet.                   |
| Clear status messages | Done for the room: joining, reconnecting and error messages.                           |
| Delay and drop tests  | Planned, together with the held seat.                                                  |

## How much a player downloads

The first visit loads about 2 MB. The pictures and letters of a design are downloaded when that design is first
shown, and kept. They are never checked again, so give a changed picture a **new file name**.

## How to test delay and drops

In Chrome, open the developer tools and go to the **Network** tab. The speed menu there lets you add a custom profile with 400 ms of latency, or switch to **Offline**. To try the offline app, build it first with `pnpm build`, because `pnpm dev` does not save anything for offline use. Reload the page after choosing a profile. An open connection may not be affected, so for a drop test you can also turn Wi-Fi off on a real phone.
