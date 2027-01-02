-- Players and match results.
-- Phones use the public key, so these rules decide what a phone may read or change.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 16 and name !~ '[<>[:cntrl:]]'),
  avatar text not null check (avatar ~ '^(scythe|bastion|volt|cinder|wraith|longshot)-(gold|mint|sky|rose)$'),
  created_at timestamptz not null default now()
);

create table public.matches (
  id uuid primary key default gen_random_uuid(),
  game text not null,
  rounds integer not null check (rounds >= 0),
  ended_at timestamptz not null default now()
);

create table public.match_players (
  match_id uuid not null references public.matches (id) on delete cascade,
  player_id uuid not null references public.profiles (id) on delete cascade,
  won boolean not null,
  primary key (match_id, player_id)
);
create index match_players_by_player on public.match_players (player_id);

alter table public.profiles enable row level security;
alter table public.matches enable row level security;
alter table public.match_players enable row level security;

-- Start from nothing, then allow only what is needed.
revoke all on public.profiles, public.matches, public.match_players from anon, authenticated;
grant all on public.profiles, public.matches, public.match_players to service_role;

-- Signed-in players, guests included, can see profiles and change only their own.
grant select, insert (id, name, avatar), update (id, name, avatar) on public.profiles to authenticated;
create policy "Players can see profiles" on public.profiles for select to authenticated using (true);
create policy "Players create their own profile" on public.profiles for insert to authenticated
  with check (id = (select auth.uid()));
create policy "Players change their own profile" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Everyone signed in can read results. Only the match server, which uses the secret key, can write them.
grant select on public.matches, public.match_players to authenticated;
create policy "Players can see matches" on public.matches for select to authenticated using (true);
create policy "Players can see who played" on public.match_players for select to authenticated using (true);
