# Plan

Everything here can change. The day-by-day timeline is shared separately.

## The idea

- The hub and the games are separate. The hub knows players and rooms. A game gets a room, players and settings, and reports when it ends.
- The match server is the referee. Phones send a move. The server plays the turn and decides who won.
- A turn: everyone plans in secret, moves are revealed together, the turn plays out, and a match ends when one bot is left.
- The first online version has one game, one arena and two players, with guest names and invite links.

## Tools

| Part                  | Tool                                     | Status                               |
| --------------------- | ---------------------------------------- | ------------------------------------ |
| Hub                   | React, Vite, Tailwind                    | Started                              |
| Drawing Scrapfall     | Phaser                                   | Started                              |
| Match server          | Colyseus                                 | Started                              |
| Accounts and database | Supabase                                 | Tables written, project not made yet |
| Putting it online     | Cloudflare Pages (app), Railway (server) | Not started                          |
| App stores            | Capacitor                                | Not started                          |

## Done

- [x] New project layout
- [x] Scrapfall's rules moved to `packages/shared`, with their tests
- [x] Home screen, bot choice and results
- [x] A whole battle against the computer, drawn with Phaser
- [x] A server room that two players can join and mark themselves ready
- [x] Guest profiles: nickname and ready-made picture
- [x] Invite links and a lobby
- [x] Four complete designs, built into the real game ([see them](designs.md))
- [x] Three arenas with platforms, walls and blocks that break, and bots that tumble
- [x] The room survives bad internet: your seat is held for 60 seconds
- [x] The app opens without internet after the first visit

## Next

- [ ] Pick one of the four designs
- [ ] Make the Supabase project and connect it (steps in `supabase/README.md`)
- [ ] Put the app online so the team can open it with a link
- [ ] Play it on real phones and fix what feels bad
- [ ] Choose what makes Scrapfall different
- [ ] Online match: secret moves, one result for both phones, a 30 second limit
- [ ] Try the quick phrases with the real Supabase project (the code is written)
- [ ] Online rematch
- [ ] Coming back in the middle of an online match
- [ ] Friends, block and report
- [ ] Bhabhi Thulla (write down our house rules first), then a color-matching card game

## Still to decide

- The app's name, before the first store build
- Who owns what, and how money is split if there ever is any
