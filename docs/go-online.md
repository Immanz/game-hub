# Put the app online

**Who:** Gujjar, for the app. The match server is Arain's part.

This puts the app on a web address that works anywhere, with Cloudflare. Every merge into `main` then updates it by itself.

**What works without a match server:** the home screen, guest login, profiles, and battles against the computer, also offline. Rooms say "Online rooms are not open yet" until Arain's server is online.

## Once: connect the project

1. Make a free account at https://dash.cloudflare.com.
2. Open **Workers & Pages**, press **Create application**, and choose the `game-hub` repository from GitHub. Keep the name `game-hub`.
3. Open the new project, then **Settings**, then **Build**. Fill in:

   | Box               | Value                              |
   | ----------------- | ---------------------------------- |
   | Build command     | `pnpm build`                       |
   | Deploy command    | `npx wrangler deploy`              |
   | Root directory    | Leave it as the top of the project |
   | Production branch | `main`                             |

4. On the same page, under **Build variables and secrets**, add:

   | Name                     | Value                                         |
   | ------------------------ | --------------------------------------------- |
   | `VITE_SUPABASE_URL`      | The project URL from Supabase                 |
   | `VITE_SUPABASE_ANON_KEY` | The **publishable** key. Never the secret key |

5. Merge something into `main`, or press **Retry build** on the last build.

The file `wrangler.jsonc` tells Cloudflare which folder to put online. The versions of Node and pnpm are picked up by themselves.

Cloudflare can also make a test address for other branches. Anyone with such an address can open it.

## Check it

- [ ] The home screen opens on a phone that is not on your Wi-Fi
- [ ] A new player can pick a name, and it shows up in the `profiles` table
- [ ] A battle against the computer starts and ends
- [ ] After one visit, the app opens in airplane mode
- [ ] **Invite a friend** says that rooms are not open yet

## Later: connect the match server

When Arain's server is online, add `VITE_COLYSEUS_URL` with its address, like `wss://server.example.com`. Then build again, because settings are only read while building. Now two phones on different internet can meet in a room.
