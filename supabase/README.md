# Supabase setup (once, by the Hub lead)

1. Make a free account and a project at https://supabase.com. Save the database password in a password manager, never in this repository.
2. In the project, open **SQL Editor**, paste the file from `migrations/`, and press **Run**.
3. Open **Authentication**, then the sign-in settings, and turn on **anonymous sign-ins**. This lets people play as guests.
4. Open the **API keys** page. Copy `.env.example` to `apps/web/.env` and fill in the project address and the public key (`sb_publishable_...`, or the older `anon` key).
5. Restart `pnpm dev`. Save your profile in the app, then look for it in the `profiles` table.

The **secret** key (`sb_secret_...` or `service_role`) can change everything. It belongs only in `apps/server/.env` and in the server host's settings. Never put it in `apps/web`, in chat or on GitHub.

Need to change a table later? Add a new file to `migrations/`. Do not edit one that has already been run.
