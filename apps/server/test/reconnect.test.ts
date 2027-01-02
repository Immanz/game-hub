// Runs the lobby code from the app against the real match server, through bad internet.
import A from 'node:assert/strict';
import { after, before, describe, test, type TestContext } from 'node:test';
import type { AddressInfo } from 'node:net';
import { matchMaker } from 'colyseus';
import type { BotId } from '@game-hub/shared/scrapfall';
import { createLobby, type TokenStore } from '../../web/src/hub/lobby.ts';
import app from '../src/app.config.ts';
import type { ScrapfallRoom } from '../src/rooms/ScrapfallRoom.ts';
import { badInternet } from './bad-internet.ts';

let port = 0;
before(async () => {
  console.info = () => {}; // Colyseus reports every retry.
  await app.listen(0);
  port = (app.transport.server!.address() as AddressInfo).port;
});
after(() => app.gracefullyShutdown(false));

function tokenStore(): TokenStore {
  let saved = '';
  return {
    read: (roomId) => (saved.startsWith(`${roomId}:`) ? saved : null),
    write: (token) => (saved = token),
  };
}

/** A player with their own bad internet. */
async function phone(t: TestContext, name: string, bot: BotId, tokens = tokenStore(), pingMs?: number) {
  const internet = await badInternet(port);
  const lobby = createLobby(internet.address, tokens, pingMs);
  t.after(() => {
    lobby.leave();
    internet.close();
  });
  const me = { name, bot, avatar: 'volt-mint' as const };
  return { lobby, internet, tokens, me, view: lobby.getView };
}

async function until(what: string, check: () => unknown, ms = 6000) {
  for (const end = Date.now() + ms; !check(); await new Promise((done) => setTimeout(done, 5))) {
    if (Date.now() > end) A.fail(`Waited too long until ${what}`);
  }
}

const roomOf = (id: string) => matchMaker.getLocalRoomById(id) as unknown as ScrapfallRoom;
const namesIn = (id: string) => [...roomOf(id).state.players.values()].map((p) => p.name);

async function twoPlayers(t: TestContext) {
  const ana = await phone(t, 'Ana', 'volt');
  const ben = await phone(t, 'Ben', 'cinder');
  const id = (await ana.lobby.create(ana.me))!;
  ben.lobby.enter(id, ben.me);
  await until('both see each other', () => ana.view().seats.length + ben.view().seats.length === 4);
  return { ana, ben, id };
}

// All at the same time, because most of the time is spent waiting for the slow internet.
describe('bad internet', { concurrency: true }, () => {
  test('a dropped player gets the same seat back, and nobody else can take it', async (t) => {
    const { ana, ben, id } = await twoPlayers(t);
    const seat = ana.view().myId;
    ana.internet.goOffline();
    await until('Ana is reconnecting', () => ana.view().reconnecting);
    A.equal(ana.view().seats.length, 2, 'the lobby stays on screen');
    await until('Ben sees it', () => ben.view().seats.some((p) => p.name === 'Ana' && !p.connected));

    // Chosen without internet, so it must be sent again later.
    ana.lobby.pickBot('wraith');
    ana.lobby.setReady(true);

    const cy = await phone(t, 'Cy', 'volt');
    cy.lobby.enter(id, cy.me);
    await until('Cy is refused', () => cy.view().problem);
    A.match(cy.view().problem, /full/);

    ana.internet.restore();
    await until('Ana is back', () => !ana.view().reconnecting);
    A.equal(ana.view().myId, seat);
    await until('Ben sees the new choice', () =>
      ben.view().seats.some((p) => p.id === seat && p.connected && p.bot === 'wraith' && p.ready),
    );
    A.deepEqual(namesIn(id), ['Ana', 'Ben']);
  });

  test('a page reload gives the same seat back', async (t) => {
    const { ana, id } = await twoPlayers(t);
    const seat = ana.view().myId;
    ana.internet.goOffline();
    const reloaded = await phone(t, 'Ana', 'volt', ana.tokens);
    reloaded.lobby.enter(id, reloaded.me);
    await until('Ana is back', () => reloaded.view().seats.length === 2);
    A.equal(reloaded.view().myId, seat);
    A.deepEqual(namesIn(id), ['Ana', 'Ben']);
  });

  test('pressing Back frees the seat at once', async (t) => {
    const { ana, ben, id } = await twoPlayers(t);
    ben.lobby.leave();
    await until('the seat is free', () => namesIn(id).length === 1, 3000);
    const cy = await phone(t, 'Cy', 'volt');
    cy.lobby.enter(id, cy.me);
    await until('Cy is in', () => ana.view().seats.some((p) => p.name === 'Cy'));
  });

  test('the seat is free after the hold time, and the player who lost it is told', async (t) => {
    const { ana, ben, id } = await twoPlayers(t);
    roomOf(id).holdSeatMs = 300;
    ben.internet.goOffline();
    await until('the seat is free', () => namesIn(id).length === 1);
    await until('Ana sees it', () => ana.view().seats.length === 1);

    // Ben can still come back while the room has space, and keeps the bot they chose.
    ben.lobby.pickBot('scythe');
    ben.internet.restore();
    await until('Ben is back', () => !ben.view().reconnecting);
    A.deepEqual(
      [...roomOf(id).state.players.values()].map((p) => p.bot),
      ['volt', 'scythe'],
    );
  });

  test('a cut in the middle of joining or coming back leaves no ghost', async (t) => {
    const ana = await phone(t, 'Ana', 'volt');
    const ben = await phone(t, 'Ben', 'cinder');
    const id = (await ana.lobby.create(ana.me))!;

    // The server has given Ben a seat, but the answer is still on its way when the connection breaks.
    ben.lobby.enter(id, ben.me);
    await until('the server knows Ben', () => namesIn(id).length === 2);
    ben.internet.cut();
    await until('Ben is in', () => ben.view().seats.length === 2);
    A.deepEqual(namesIn(id), ['Ana', 'Ben']);

    // The same while coming back.
    const seat = ben.view().myId;
    const onServer = () => roomOf(id).state.players.get(seat);
    ben.internet.cut();
    await until('the server sees the drop', () => onServer()?.connected === false);
    await until('the server sees Ben return', () => onServer()?.connected);
    ben.internet.cut();
    await until('the server sees the second drop', () => onServer()?.connected === false);
    await until('Ben is back', () => onServer()?.connected && !ben.view().reconnecting);
    A.equal(ben.view().myId, seat);
  });

  test('making a room survives one lost connection', async (t) => {
    const ana = await phone(t, 'Ana', 'volt');
    const making = ana.lobby.create(ana.me);
    await new Promise((done) => setTimeout(done, 100));
    ana.internet.cut();
    A.ok(await making);
    await until('Ana is in', () => ana.view().seats.length === 1);
  });

  test('leaving without internet does not lock you out', async (t) => {
    const { ben, id } = await twoPlayers(t);
    ben.internet.goOffline();
    await until('Ben is reconnecting', () => ben.view().reconnecting);
    ben.lobby.leave();
    ben.internet.restore();
    ben.lobby.enter(id, ben.me);
    await until('Ben is back', () => ben.view().seats.length === 2);
    A.deepEqual(namesIn(id), ['Ana', 'Ben']);
  });

  test('a connection that died without saying so is noticed', async (t) => {
    const ana = await phone(t, 'Ana', 'volt', undefined, 500);
    await ana.lobby.create(ana.me);
    await until('Ana is in', () => ana.view().seats.length === 1);
    const seat = ana.view().myId;
    ana.internet.goSilent();
    await until('Ana is reconnecting', () => ana.view().reconnecting);
    ana.internet.goOffline();
    ana.internet.restore();
    await until('Ana is back', () => !ana.view().reconnecting);
    A.equal(ana.view().myId, seat);
  });
});
