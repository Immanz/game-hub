import { matchMaker } from 'colyseus';
import { after, before, test } from 'node:test';
import A from 'node:assert/strict';
import { boot, type ColyseusTestServer } from '@colyseus/testing';
import app from '../src/app.config.ts';
import type { ScrapfallRoom } from '../src/rooms/ScrapfallRoom.ts';

let server: ColyseusTestServer<typeof app>;
before(async () => {
  server = await boot(app);
});
after(async () => {
  await server.shutdown();
});

test('two players can join, and a third cannot', async () => {
  const room = await server.createRoom('scrapfall', {});
  await server.connectTo(room, { name: 'Ana', bot: 'volt' });
  await server.connectTo(room, { name: 'Ben', bot: 'cinder' });
  A.deepEqual(
    [...room.state.players.values()].map((p) => [p.name, p.bot]),
    [
      ['Ana', 'volt'],
      ['Ben', 'cinder'],
    ],
  );
  await A.rejects(server.connectTo(room, { name: 'Cy', bot: 'volt' }));
});

test('bad nicknames and bots are replaced, not trusted', async () => {
  const room = await server.createRoom('scrapfall', {});
  await server.connectTo(room, { name: '<<<>>>', bot: 'toString' });
  const [player] = [...room.state.players.values()];
  A.equal(player?.name, 'Player');
  A.equal(player?.bot, 'scythe');
});

test('ready is saved, and leaving frees the seat', async () => {
  const room = await server.createRoom('scrapfall', {});
  const ana = await server.connectTo(room, { name: 'Ana', bot: 'volt' });
  const ben = await server.connectTo(room, { name: 'Ben', bot: 'cinder' });
  ana.send('ready', { ready: true });
  await room.waitForNextPatch();
  A.equal(room.state.players.get(ana.sessionId)?.ready, true);
  A.equal(room.state.players.get(ben.sessionId)?.ready, false);
  await ben.leave();
  A.equal(room.state.players.size, 1);
  await server.connectTo(room, { name: 'Cy', bot: 'volt' });
  A.equal(room.state.players.size, 2);
});

test('a player can change bot until they are ready', async () => {
  const room = await server.createRoom('scrapfall', {});
  const ana = await server.connectTo(room, { name: 'Ana', avatar: 'volt-mint', bot: 'volt' });
  const seat = room.state.players.get(ana.sessionId)!;
  A.equal(seat.avatar, 'volt-mint');
  ana.send('pickBot', { bot: 'wraith' });
  await room.waitForNextPatch();
  A.equal(seat.bot, 'wraith');
  ana.send('pickBot', { bot: 'not a bot' });
  ana.send('ready', { ready: true });
  ana.send('pickBot', { bot: 'cinder' });
  await room.waitForNextPatch();
  A.equal(seat.ready, true);
  A.equal(seat.bot, 'wraith');
});

test('an invite link still works after everyone left, but not forever', async () => {
  const room = await server.createRoom('scrapfall', {});
  const ana = await server.connectTo(room, { name: 'Ana', bot: 'volt' });
  await ana.leave();
  await new Promise((done) => setTimeout(done, 50));
  const back = await server.connectTo(room, { name: 'Ana', bot: 'volt' });
  A.equal(room.state.players.size, 1);

  (room as unknown as ScrapfallRoom).keepEmptyMs = 20;
  await back.leave();
  await new Promise((done) => setTimeout(done, 300));
  A.equal(Boolean(matchMaker.getLocalRoomById(room.roomId)), false);
});
