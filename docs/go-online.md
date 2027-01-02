# Put the app online

**Who:** Gujjar, for the app. The match server is Arain's part.

This puts the app on a web address that works anywhere, with Cloudflare Pages. Every merge into `main` then updates it by itself.

**What works without a match server:** the home screen, guest login, profiles, and battles against the computer, also offline. Rooms say "Online rooms are not open yet" until Arain's server is online.

## Once: make the project

1. Make a free account at https://dash.cloudflare.com.
2. Open **Workers & Pages** and press **Create application**.
3. At the bottom of the page, press **Get started** or **Continue to Pages**, then **Import an existing Git repository**. Cloudflare may suggest Workers for new projects. Both work, but these steps are for Pages.
4. Choose **GitHub**, allow only the `game-hub` repository, pick it and press **Begin setup**.
5. Fill in:

   | Box                    | Value           |
   | ---------------------- | --------------- |
   | Production branch      | `main`          |
   | Framework preset       | None            |
   | Build command          | `pnpm build`    |
   | Build output directory | `apps/web/dist` |
   | Root directory         | Leave empty     |

6. Open **Environment variables** and add:

   | Name                     | Value                                         |
   | ------------------------ | --------------------------------------------- |
   | `NODE_VERSION`           | `24`                                          |
   | `PNPM_VERSION`           | `12.31.0`                                     |
   | `VITE_SUPABASE_URL`      | The project URL from Supabase                 |
   | `VITE_SUPABASE_ANON_KEY` | The **publishable** key. Never the secret key |

7. Press **Save and Deploy**.

Cloudflare also makes a test address for every pull request. Anyone with such an address can open it.

## Check it

- [ ] The home screen opens on a phone that is not on your Wi-Fi
- [ ] A new player can pick a name, and it shows up in the `profiles` table
- [ ] A battle against the computer starts and ends
- [ ] After one visit, the app opens in airplane mode
- [ ] **Invite a friend** says that rooms are not open yet

## Later: connect the match server

When Arain's server is online, add `VITE_COLYSEUS_URL` with its address, like `wss://server.example.com`. Then start a new deployment, because settings are only read while building. Now two phones on different internet can meet in a room.
