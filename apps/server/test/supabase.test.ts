// Saving match results, tried against a pretend Supabase.
import test, { afterEach, beforeEach } from 'node:test';
import A from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { persistMatchResult } from '../src/supabase.ts';

const ANA = '00000000-0000-4000-8000-000000000001',
  BEN = '00000000-0000-4000-8000-000000000002';
const match = { matchId: '00000000-0000-4000-8000-000000000009', winnerIds: [ANA], rounds: 3 };
const save = () => persistMatchResult('scrapfall', match, [ANA, BEN]);

type Row = Record<string, unknown>;
let supabase: Server;
let tables: Record<string, Map<string, Row>>;
let refuse = '';

beforeEach(async (t) => {
  tables = { matches: new Map(), match_players: new Map() };
  refuse = '';
  supabase = createServer(async (request, response) => {
    let body = '';
    for await (const part of request) body += part;
    const name = request.url!.split('/').pop()!,
      rows = [JSON.parse(body)].flat() as Row[],
      key = (row: Row) => (name === 'matches' ? String(row.id) : `${row.match_id} ${row.player_id}`),
      table = tables[name]!,
      skip = String(request.headers.prefer).includes('resolution=ignore-duplicates');
    const allowed = request.headers.apikey === 'test-key' && name !== refuse;
    const clash = rows.some((row) => table.has(key(row))) && !skip;
    if (allowed && !clash) for (const row of rows) if (!table.has(key(row))) table.set(key(row), row);
    response.writeHead(!allowed ? 403 : clash ? 409 : 201).end();
  });
  await new Promise<void>((done) => supabase.listen(0, '127.0.0.1', done));
  process.env.SUPABASE_URL = `http://127.0.0.1:${(supabase.address() as AddressInfo).port}/`;
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-key';
  (t as import('node:test').TestContext).mock.method(console, 'error', () => {});
});
afterEach(() => {
  supabase.close();
  supabase.closeAllConnections();
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
});

test('a match and its players are saved', async () => {
  A.equal(await save(), true);
  A.deepEqual([...tables.matches!.values()], [{ id: match.matchId, game: 'scrapfall', rounds: 3 }]);
  A.deepEqual(
    [...tables.match_players!.values()],
    [
      { match_id: match.matchId, player_id: ANA, won: true },
      { match_id: match.matchId, player_id: BEN, won: false },
    ],
  );
});

test('a half-saved match can be finished by saving again', async () => {
  refuse = 'match_players';
  A.equal(await save(), false);
  A.equal(tables.matches!.size, 1);
  refuse = '';
  A.equal(await save(), true);
  A.equal(await save(), true, 'saving twice is safe');
  A.equal(tables.matches!.size, 1);
  A.equal(tables.match_players!.size, 2);
});

test('no internet gives false and never throws', async () => {
  supabase.close();
  supabase.closeAllConnections();
  A.equal(await save(), false);
});

test('without settings nothing is sent', async () => {
  process.env.SUPABASE_URL = '';
  A.equal(await save(), true);
  A.equal(tables.matches!.size, 0);
});
