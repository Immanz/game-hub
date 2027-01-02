# How it works

Game Hub is one app for multiplayer games. The first game is Scrapfall. Two bots fight in one arena. Each player picks a move in secret, then both moves happen at the same time.

## The parts

| Part         | Folder                | What it does                                                                |
| ------------ | --------------------- | --------------------------------------------------------------------------- |
| Hub          | `apps/web/src/hub`    | Screens for the profile, home, room and practice. Opens games.              |
| Games        | `apps/web/src/games`  | What each game looks like. Scrapfall draws with Phaser.                     |
| Shared rules | `packages/shared/src` | The Scrapfall rules, the message types and the contract every game follows. |
| Match server | `apps/server/src`     | A Colyseus server that holds rooms.                                         |
| Database     | `supabase/migrations` | Tables for profiles and match results.                                      |

The hub and the games are separate. The hub knows about players and rooms. A game is given the players and settings, and tells the hub when the match ends. See [Add a game](add-a-game.md).

## What works today

- A full Scrapfall battle against the computer. It runs on your phone or computer and does not use the match server.
- A guest profile with a nickname and a ready-made picture, saved on the device.
- Rooms for two players with an invite link. Each player picks a bot and presses Ready.
- A player whose internet drops joins the room again by themselves, if the seat is still free. See [Bad internet](bad-internet.md).
- After the first visit the app opens without internet, and you can play the computer.
- Four designs to choose from. See [Four designs](designs.md).
- Quick phrases and emotes in a room. They need Supabase, so they stay hidden until that project is made.
- The app copies the profile to Supabase if the Supabase settings are filled in. The Supabase project is not made yet.

## What is planned

- The match server holding the seat of a player who dropped.
- Online battles. When both players are ready today, the room only says that online battles are still being built.
- A time limit enforced by the server.
- Saving match results to the database.

## One online turn (planned)

The message names below are already written in `packages/shared/src/messages.ts`. The server does not handle `lockIn`, and does not send `turnResult`, yet.

```mermaid
sequenceDiagram
    participant A as Phone A
    participant S as Match server
    participant R as Shared rules
    participant B as Phone B
    A->>S: lockIn (round, choice)
    Note over S: Keeps A's move secret
    B->>S: lockIn (round, choice)
    S->>R: Play the turn with both moves
    R-->>S: New state
    S->>A: turnResult (round, choices, state)
    S->>B: turnResult (round, choices, state)
    Note over A,B: Each phone plays the moves, then copies the server's state
```

1. Each player chooses a move: a weapon, an angle and a power.
2. The phone sends that choice to the server. It does not send damage, health or positions.
3. The server waits until both moves are in. If a player runs out of time, it uses a small default hop.
4. The server plays the turn with the shared rules and decides what happened.
5. The server sends the same result to both phones.
6. Each phone animates the turn, then replaces its own state with the server's state.

## Why the rules are shared

The rules have no drawing, no network code and no hidden randomness. The same state and the same moves always give the same result. This lets one file serve the practice game today and the server referee later.

## Keeping moves secret

Everyone in a room receives the Colyseus room state. A move that is not revealed yet must never be stored there. Today the room state holds only the phase and each player's name, picture, bot and ready flag.
