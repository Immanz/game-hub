// Runs the lobby against the real match server.
import test, { after, before, type TestContext } from 'node:test';
import A from 'node:assert/strict';
import { createServer, type AddressInfo } from 'node:net';
import type { BotId } from '@game-hub/shared/scrapfall';
import app from '../../server/src/app.config.ts';
import { createLobby, serverAddress, type TokenStore } from '../src/hub/lobby.ts';

let address = '';
before(async () => {
  await app.listen(0);
  address = `http://127.0.0.1:${(app.transport.server!.address() as AddressInfo).port}`;
});
after(() => app.gracefullyShutdown(false));

function phone(t: TestContext, name: string, bot: BotId, server = address) {
  let saved = '';
  const tokens: TokenStore = {
    read: (roomId) => (saved.startsWith(`${roomId}:`) ? saved : null),
    write: (token) => (saved = token),
  };
  const lobby = createLobby(server, tokens);
  t.after(lobby.leave);
  return { ...lobby, me: { name, bot, avatar: 'volt-mint' as const } };
}

async function until(what: string, check: () => unknown) {
  for (const end = Date.now() + 5000; !check(); await new Promise((done) => setTimeout(done, 5)))
    if (Date.now() > end) A.fail(`Waited too long until ${what}`);
}

async function twoPlayers(t: TestContext) {
  const ana = phone(t, 'Ana', 'volt'),
    ben = phone(t, 'Ben', 'cinder');
  const id = (await ana.create(ana.me))!;
  ben.enter(id, ben.me);
  await until('both see each other', () => ana.getView().seats.length + ben.getView().seats.length === 4);
  return { ana, ben, id };
}

test('the match server is found at home and online', () => {
  const home = { protocol: 'http:', hostname: '192.168.1.5' },
    online = { protocol: 'https:', hostname: 'example.com' };
  A.equal(serverAddress(undefined, home), 'http://192.168.1.5:2567');
  A.equal(serverAddress('', home), 'http://192.168.1.5:2567');
  A.equal(serverAddress('wss://match.example.com', online), 'wss://match.example.com');
  A.equal(serverAddress('', online), null, 'no match server there yet');
});

test('a ws:// address works too', async (t) => {
  const ana = phone(t, 'Ana', 'volt', address.replace('http', 'ws'));
  A.ok(await ana.create(ana.me));
});

test('two players meet, change bot and get ready', async (t) => {
  const { ana, ben } = await twoPlayers(t);
  ana.pickBot('wraith');
  ana.setReady(true);
  const seen = () => ben.getView().seats.find((seat) => seat.name === 'Ana')!;
  await until('Ben sees it', () => seen().ready);
  A.equal(seen().bot, 'wraith');
  A.equal(ben.getView().wanted?.ready, false);
});

test('a third player hears that the room is full', async (t) => {
  const { id } = await twoPlayers(t);
  const cy = phone(t, 'Cy', 'scythe');
  cy.enter(id, cy.me);
  await until('Cy is refused', () => cy.getView().problem);
  A.match(cy.getView().problem, /full/);
});

test('leaving frees the seat and clears the screen', async (t) => {
  const { ana, ben } = await twoPlayers(t);
  ben.leave();
  A.deepEqual(ben.getView().seats, []);
  await until('Ana is alone', () => ana.getView().seats.length === 1);
});

test('walking away while a room is being made does not bring you back to it', async (t) => {
  const ana = phone(t, 'Ana', 'volt');
  const making = ana.create(ana.me);
  ana.leave();
  A.equal(await making, null);
  A.deepEqual(ana.getView().seats, []);
});

test('no match server is a problem you hear about, unless you already left', async (t) => {
  // A port that nobody listens on.
  const free = createServer();
  await new Promise<void>((done) => free.listen(0, '127.0.0.1', done));
  const { port } = free.address() as AddressInfo;
  await new Promise((done) => free.close(done));
  const ana = phone(t, 'Ana', 'volt', `http://127.0.0.1:${port}`);
  await A.rejects(ana.create(ana.me));
  const making = ana.create(ana.me);
  ana.leave();
  A.equal(await making, null);
});
