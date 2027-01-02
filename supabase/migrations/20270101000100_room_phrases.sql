-- Quick phrases in a room travel over private Realtime channels named "room:<room id>".
-- Supabase asks these rules when a phone joins a channel. Nothing is saved in the table.
--
-- What this protects:
--   * Only signed-in players, guests included, can listen or send. The public key alone is not enough.
--   * Only on topics that start with "room:", and only Broadcast messages (no Presence).
--
-- What this does not protect:
--   * Anyone signed in who knows a room's id can listen and send there, even without a seat in the room.
--     The database does not know who is in a room, because rooms live on the match server.
--   * It does not check what is inside a message, how often one is sent, or who it says it is from.
--     A changed app can pretend to be another player. So every phone drops unknown phrase ids and
--     limits the speed itself, and nothing important may ever depend on these messages.
--   * Public channels skip these rules. Turn off "Allow public access" in the Realtime settings.
--
-- Row level security is already on for realtime.messages. Turning it on here would fail.

create policy "Players can receive room phrases" on realtime.messages for select to authenticated
  using (extension = 'broadcast' and (select realtime.topic()) like 'room:_%');
create policy "Players can send room phrases" on realtime.messages for insert to authenticated
  with check (extension = 'broadcast' and (select realtime.topic()) like 'room:_%');
