// Two phones play whole matches: the app's room and battle code against the real match server.
import A from 'node:assert/strict';
import { after, before, describe, test, type TestContext } from 'node:test';
import type { AddressInfo } from 'node:net';
import { matchMaker } from 'colyseus';
import { pick, type BotId } from '@game-hub/shared/scrapfall';
import { Battle, ServerOpponent } from '../../web/src/games/scrapfall/battle.ts';
import { createLobby } from '../../web/src/hub/lobby.ts';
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

async function until(what: string, check: () => unknown, ms = 40_000) {
  for (const end = Date.now() + ms; !check(); await new Promise((done) => setTimeout(done, 5))) {
    if (Date.now() > end) A.fail(`Waited too long until ${what}`);
  }
}

/** A phone with a player who picks moves like the computer does. Watching a turn goes very fast. */
async function phone(t: TestContext, name: string, bot: BotId, delay: number) {
  const internet = await badInternet(port, delay, delay / 4);
  let saved = '';
  const lobby = createLobby(internet.address, {
    read: (id) => (saved.startsWith(`${id}:`) ? saved : null),
    write: (token) => (saved = token),
  });
  const me = { name, bot, avatar: 'volt-mint' as const };
  let battle: Battle | null = null,
    key = '';
  const player = { lobby, internet, me, view: lobby.getView, playing: true, battle: () => battle };
  const timer = setInterval(() => {
    const match = lobby.getView().match;
    if (!match) return void (key = '');
    if (match.battle.key !== key) {
      key = match.battle.key;
      const { state, link, seat, secondsLeft } = match.battle;
      battle = new Battle(state, new ServerOpponent(link), seat, secondsLeft);
    }
    if (!battle || !player.playing) return;
    if (battle.phase === 'plan' && battle.me.alive && !battle.world.s.winners) {
      const { w, a = 0, p = 0 } = pick(battle.world, battle.seat, 'champion');
      battle.weapon = w;
      battle.aim = { x: Math.cos(a) * p * 130, y: Math.sin(a) * p * 130 };
      void battle.lockIn();
    }
    for (let i = 0; i < 20; i++) battle.update(0.1, false);
  }, 5);
  t.after(() => {
    clearInterval(timer);
    lobby.leave();
    internet.close();
  });
  return player;
}
type Phone = Awaited<ReturnType<typeof phone>>;

async function bothReady(t: TestContext, delay: number) {
  const ana = await phone(t, 'Ana', 'scythe', delay);
  const ben = await phone(t, 'Ben', 'cinder', delay);
  const id = (await ana.lobby.create(ana.me))!;
  ben.lobby.enter(id, ben.me);
  await until('both see each other', () => ana.view().seats.length + ben.view().seats.length === 4);
  const room = matchMaker.getLocalRoomById(id) as unknown as ScrapfallRoom;
  room.maxMessagesPerSecond = 1000; // These phones play much faster than people.
  ana.lobby.setReady(true);
  ben.lobby.setReady(true);
  await until('the match starts', () => ana.view().match && ben.view().match);
  return { ana, ben, room };
}

async function finish(...phones: Phone[]) {
  await until('both know the result and have watched the end', () =>
    phones.every((p) => p.view().match?.over && p.battle()?.world.s.winners),
  );
  const [first, second] = phones.map((p) => ({ ...p.battle()!.world.s, over: p.view().match!.over }));
  A.deepEqual(first, second, 'both phones show the same battle');
  A.deepEqual(first!.over!.winners, first!.winners);
}

describe('whole online matches', { concurrency: true }, () => {
  test('a match and a rematch on slow internet', async (t) => {
    const { ana, ben } = await bothReady(t, 100);
    const first = ana.view().match!.battle;
    A.notEqual(first.seat, ben.view().match!.battle.seat);
    A.deepEqual(ana.view().match!.names, ben.view().match!.names);
    await finish(ana, ben);
    A.equal(ana.view().wanted!.ready, false, 'a rematch is never asked for by itself');

    ana.lobby.setReady(true);
    await until('Ben sees that Ana wants more', () =>
      ben.view().seats.some((p) => p.name === 'Ana' && p.ready),
    );
    A.equal(ben.view().match!.battle.matchId, first.matchId, 'nothing starts until Ben agrees');
    ben.lobby.setReady(true);
    await until('the rematch starts', () =>
      [ana, ben].every((p) => p.view().match!.battle.matchId !== first.matchId),
    );
    await finish(ana, ben);
  });

  test('a match where both connections keep breaking', async (t) => {
    const { ana, ben, room } = await bothReady(t, 40);
    let round = 0,
      cuts = 0;
    await until('the match ends', () => {
      const { state, over } = room['match']!;
      if (state.round > round) {
        round = state.round;
        // One phone each round, and sometimes both.
        if (round % 3) ana.internet.cut();
        if (round % 3 !== 1) ben.internet.cut();
        cuts++;
      }
      return over;
    });
    await finish(ana, ben);
    A.ok(cuts >= 2, `the match had ${cuts} cuts`);
    t.diagnostic(`${cuts} rounds, each with a broken connection`);
  });

  test('a player who leaves loses, and the other can go back to the lobby', async (t) => {
    const { ana, ben, room } = await bothReady(t, 40);
    ana.playing = ben.playing = false;
    ana.lobby.leave();
    await until('Ben wins', () => ben.view().match?.over);
    const { over, battle, names } = ben.view().match!;
    A.deepEqual([over!.winners, over!.left], [[battle.seat], true]);
    A.deepEqual([...names].sort(), ['Ana', 'Ben'], 'the name stays known');
    ben.lobby.closeMatch();
    A.equal(ben.view().match, null);
    A.equal(room.state.phase, 'lobby');
  });
});
