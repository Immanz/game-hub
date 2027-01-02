// Whole online matches against the real match server, played by pretend phones.
import A from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, describe, test, type TestContext } from 'node:test';
import type { AddressInfo } from 'node:net';
import { Client, type Room } from '@colyseus/sdk';
import { matchMaker } from 'colyseus';
import {
  DEFAULT_CHOICE,
  TURN_SECONDS,
  type ClientMessages,
  type MatchOver,
  type MatchStart,
  type TurnResult,
} from '@game-hub/shared';
import { load, pick, turn, type BotId, type Choice, type State } from '@game-hub/shared/scrapfall';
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

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
async function until(what: string, check: () => unknown, ms = 6000) {
  for (const end = Date.now() + ms; !check(); await wait(3))
    if (Date.now() > end) A.fail(`Waited too long until ${what}`);
}
const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** What the shared rules say happens. */
function playYourself(state: State, choices: (Choice | null)[]): State {
  const world = load(copy(state)),
    playing = turn(world, choices);
  while (!playing.done) playing.step();
  return copy(world.s);
}

/** A phone that only remembers what it heard. */
class Phone {
  heard: { type: string; message: unknown }[] = [];
  room!: Room;
  sit(room: Room) {
    this.room = room;
    room.reconnection.enabled = false;
    room.onMessage('*', (type, message) => void this.heard.push({ type: String(type), message }));
  }
  send<Type extends keyof ClientMessages>(type: Type, message: ClientMessages[Type]) {
    this.room.send(type, message);
  }
  all<T>(type: string) {
    return this.heard.filter((m) => m.type === type).map((m) => m.message as T);
  }
  get starts() {
    return this.all<MatchStart>('matchStart');
  }
  get results() {
    return this.all<TurnResult>('turnResult');
  }
  get overs() {
    return this.all<MatchOver>('matchOver');
  }
  /** The newest battle this phone knows. */
  get state(): State {
    return this.heard.map((m) => (m.message as { state?: State }).state).findLast((state) => state)!;
  }
}

const roomOf = (phone: Phone) => matchMaker.getLocalRoomById(phone.room.roomId) as unknown as ScrapfallRoom;

async function twoPhones(t: TestContext, anaAddress = `http://127.0.0.1:${port}`) {
  const ana = new Phone(),
    ben = new Phone();
  const anaClient = new Client(anaAddress);
  ana.sit(await anaClient.create('scrapfall', { name: 'Ana', bot: 'volt' }));
  ben.sit(
    await new Client(`http://127.0.0.1:${port}`).joinById(ana.room.roomId, { name: 'Ben', bot: 'cinder' }),
  );
  t.after(() =>
    Promise.allSettled([ana, ben].map((phone) => phone.room.connection.isOpen && phone.room.leave())),
  );
  const room = roomOf(ana);
  room.maxMessagesPerSecond = 1000; // These phones play much faster than people.
  return { ana, ben, anaClient, room };
}

async function start(ana: Phone, ben: Phone) {
  const before = [ana.starts.length, ben.starts.length] as const;
  ana.send('ready', { ready: true });
  ben.send('ready', { ready: true });
  await until('both heard the start', () => ana.starts.length > before[0] && ben.starts.length > before[1]);
}

const missile = (a = -1, p = 0.5): Choice => ({ w: 'missile', a, p });

/** Both choose like computer players until somebody has won. */
async function playToTheEnd(ana: Phone, ben: Phone) {
  const before = ana.overs.length;
  while (ana.overs.length === before) {
    const { state } = ana,
      turns = ana.results.length;
    [ana, ben].forEach((phone, seat) =>
      phone.send('lockIn', { round: state.round, choice: pick(load(copy(state)), seat, 'pro') }),
    );
    await until(
      'the turn is over',
      () => ana.results.length > turns && ben.results.length === ana.results.length,
    );
    if (ana.state.winners)
      await until('the end', () => ana.overs.length > before && ben.overs.length > before);
  }
}

test('both phones start with the same battle, each in their own seat', async (t) => {
  const { ana, ben, room } = await twoPhones(t);
  ana.send('ready', { ready: true });
  await wait(50);
  A.equal(ana.starts.length, 0, 'one ready player is not enough');
  await start(ana, ben);
  const [a, b] = [ana.starts[0]!, ben.starts[0]!];
  A.deepEqual([a.seat, b.seat], [0, 1]);
  A.deepEqual(a.players, [ana.room.sessionId, ben.room.sessionId]);
  A.deepEqual({ ...b, seat: 0 }, a);
  A.match(a.matchId, /^[\da-f-]{36}$/);
  A.deepEqual([a.last, a.secondsLeft, a.state.round, a.state.map], [null, TURN_SECONDS, 1, 0]);
  A.deepEqual(
    a.state.bots.map((bot) => bot.id),
    ['volt', 'cinder'],
  );
  A.equal(room.state.phase, 'playing');

  const lateGuest = new Client(`http://127.0.0.1:${port}`).joinById(ana.room.roomId, { name: 'Cy' });
  await A.rejects(lateGuest, (error: { code?: number }) => error.code! >= 520 && error.code! < 530);

  // Lobby buttons do nothing now.
  ana.send('ready', { ready: false });
  ana.send('pickBot', { bot: 'wraith' });
  await wait(50);
  const seat = room.state.players.get(ana.room.sessionId)!;
  A.deepEqual([seat.ready, seat.bot, room.state.phase], [true, 'volt', 'playing']);
});

test('a move stays secret until both have chosen, then both phones hear the same turn', async (t) => {
  const { ana, ben, room } = await twoPhones(t);
  const printed: unknown[] = [];
  for (const name of ['log', 'warn', 'error'] as const)
    t.mock.method(console, name, (...text: unknown[]) => void printed.push(...text));
  await start(ana, ben);
  const first = copy(ana.state),
    before = JSON.stringify(room.state),
    heard = ben.heard.length;
  ana.send('lockIn', { round: 1, choice: missile(-1.234567, 0.654321) });
  await wait(120); // Longer than two state updates.
  A.equal(ben.heard.length, heard);
  A.equal(JSON.stringify(room.state), before);
  A.equal(JSON.stringify(ben.room.state), before);
  ben.send('lockIn', { round: 1, choice: missile(-2) });
  await until('both heard the turn', () => ana.results.length && ben.results.length);
  A.deepEqual(ana.results, ben.results);
  const [result] = ana.results,
    choices = [missile(-1.234567, 0.654321), missile(-2)];
  A.deepEqual(result, { round: 1, choices, state: playYourself(first, choices) });
  A.deepEqual(printed, []);
});

test('only the first good move of a round counts, and nonsense breaks nothing', async (t) => {
  const { ana, ben, room } = await twoPhones(t);
  await start(ana, ben);
  const wrong: unknown[] = [
    undefined,
    null,
    7,
    'missile',
    {},
    { round: 1 },
    { round: 1, choice: null },
    { round: 1, choice: { w: 'rail', a: 1, p: 1 } }, // Another bot's weapon.
    { round: 1, choice: { w: 'orb', a: 1, p: 1 } }, // Still recharging.
    { round: 1, choice: { w: 'toString' } },
    { round: 1, choice: { w: ['missile'] } },
    { round: 1, choice: { w: 'missile', a: NaN, p: 1 } },
    { round: 1, choice: { w: 'missile', a: 1, p: Infinity } },
    { round: 1, choice: { w: 'missile', a: '1', p: 1 } },
  ];
  // Slower than the limit of 20 messages a second, which would close the connection.
  for (const message of wrong) {
    ana.room.send('lockIn', message);
    await wait(55);
  }
  for (const round of [0, 2, NaN, '1']) {
    ana.room.send('lockIn', { round, choice: missile() });
    await wait(55);
  }
  ana.room.send('dance', { now: true });
  ana.room.send('login', { token: 5 });
  ben.send('lockIn', { round: 1, choice: missile(-2) });
  await wait(100);
  A.equal(ana.results.length, 0, 'Ana has not really chosen yet');
  A.ok(ana.room.connection.isOpen);

  ana.room.send('lockIn', { round: 1, choice: { w: 'missile', a: -1, p: 5, extra: 'x' } });
  await until('the turn is over', () => ana.results.length && ben.results.length);
  A.deepEqual(ana.results[0]!.choices, [missile(-1, 1), missile(-2)]);

  // Sent again: only the phone that asks hears the same answer again.
  ana.send('lockIn', { round: 1, choice: missile(-3) });
  await until('the answer came again', () => ana.results.length === 2);
  A.deepEqual(ana.results[1], ana.results[0]);
  A.equal(ben.results.length, 1);

  // A second choice in the same round does not replace the first.
  ana.send('lockIn', { round: 2, choice: missile(-1) });
  ana.send('lockIn', { round: 2, choice: missile(-3) });
  await wait(50);
  ben.send('lockIn', { round: 2, choice: missile(-2) });
  await until('round 2 is over', () => ben.results.length === 2);
  A.deepEqual(ben.results[1]!.choices[0], missile(-1));
  A.equal(room.state.phase, 'playing');
});

test('whoever runs out of time gets the default move', async (t) => {
  const { ana, ben, room } = await twoPhones(t);
  room.secondMs = 8;
  await start(ana, ben);
  ana.send('lockIn', { round: 1, choice: missile() });
  await until('the time is up', () => ben.results.length);
  A.deepEqual(ben.results[0]!.choices, [missile(), DEFAULT_CHOICE]);
  await until('the next time is up too', () => ben.results.length > 1);
  A.deepEqual(ben.results[1]!.choices, [DEFAULT_CHOICE, DEFAULT_CHOICE]);
});

test('a whole match, and then a rematch with another bot', async (t) => {
  const { ana, ben, room } = await twoPhones(t);
  await start(ana, ben);
  await playToTheEnd(ana, ben);
  const [over] = ana.overs,
    last = ana.results.at(-1)!;
  A.deepEqual(ben.overs, [over]);
  A.deepEqual(over, {
    matchId: ana.starts[0]!.matchId,
    winners: last.state.winners,
    rounds: last.round,
    left: false,
  });
  A.equal(last.state.round - 1, last.round, 'the phone counts rounds the same way');
  A.deepEqual(
    ana.heard.slice(-2).map((m) => m.type),
    ['turnResult', 'matchOver'],
  );
  A.equal(room.state.phase, 'lobby');
  A.deepEqual(
    [...room.state.players.values()].map((p) => p.ready),
    [false, false],
  );

  ana.send('pickBot', { bot: 'wraith' });
  await start(ana, ben);
  const again = ana.starts[1]!;
  A.notEqual(again.matchId, over!.matchId);
  A.deepEqual([again.state.round, again.last, again.state.bots[0]!.id], [1, null, 'wraith' satisfies BotId]);
  await playToTheEnd(ana, ben);
  A.equal(ben.overs[1]!.matchId, again.matchId);
});

test('leaving during a match gives the win to the other player, and frees the seat', async (t) => {
  const { ana, ben, room } = await twoPhones(t);
  await start(ana, ben);
  for (const phone of [ana, ben]) phone.send('lockIn', { round: 1, choice: { ...DEFAULT_CHOICE } });
  await until('round 1 is over', () => ben.results.length);
  await ana.room.leave();
  await until('Ben heard it', () => ben.overs.length);
  A.deepEqual(ben.overs[0], { matchId: ben.starts[0]!.matchId, winners: [1], rounds: 1, left: true });
  A.equal(room.state.phase, 'lobby');

  const cy = new Phone();
  cy.sit(await new Client(`http://127.0.0.1:${port}`).joinById(ben.room.roomId, { name: 'Cy', bot: 'volt' }));
  await start(cy, ben);
  A.deepEqual(ben.starts[1]!.players, [ben.room.sessionId, cy.room.sessionId]);
  await Promise.all([cy.room.leave(), ben.room.leave()]);
  await until('nobody is left', () => room.state.players.size === 0);
  A.equal(room.state.phase, 'lobby');
});

test('a seat that was held too long loses the match', async (t) => {
  const { ana, ben, room } = await twoPhones(t);
  await start(ana, ben);
  room.holdSeatMs = 100;
  ana.room.connection.close();
  await until('Ben heard it', () => ben.overs.length);
  const { winners, rounds, left } = ben.overs[0]!;
  A.deepEqual({ winners, rounds, left }, { winners: [1], rounds: 0, left: true });
});

/** Ana's internet takes 400 ms for a question and its answer, and can be cut. */
async function onBadInternet(t: TestContext) {
  const internet = await badInternet(port);
  t.after(internet.close);
  const phones = await twoPhones(t, internet.address);
  const { ana, anaClient, room } = phones,
    token = ana.room.reconnectionToken;
  await start(ana, phones.ben);
  return {
    ...phones,
    async goAway() {
      internet.goOffline();
      await until('the server sees the drop', () => !room.state.players.get(ana.room.sessionId)!.connected);
    },
    async comeBack() {
      internet.restore();
      ana.heard = [];
      ana.sit(await anaClient.reconnect(token));
      await until('Ana heard where the match is', () => ana.heard.length);
    },
  };
}

// At the same time, because most of the time is spent waiting for the slow internet.
describe('on bad internet', { concurrency: true }, () => {
  test('coming back during a match, after missing a turn', async (t) => {
    const { ana, ben, room, goAway, comeBack } = await onBadInternet(t);
    const { matchId } = ana.starts[0]!;
    ana.send('lockIn', { round: 1, choice: missile(-1.1) });
    await wait(500); // It reaches the server, and then the internet is gone.
    await goAway();
    ben.send('lockIn', { round: 1, choice: missile(-2) });
    await until('Ben heard the turn', () => ben.results.length);
    A.deepEqual(ben.results[0]!.choices, [missile(-1.1), missile(-2)], 'a locked move stays locked');

    await comeBack();
    const [back] = ana.starts;
    A.equal(ana.heard.length, 1);
    A.deepEqual(back, {
      matchId,
      seat: 0,
      players: ben.starts[0]!.players,
      state: ben.state,
      last: ben.results[0],
      secondsLeft: back!.secondsLeft,
    } satisfies MatchStart);
    A.ok(back!.secondsLeft >= 1 && back!.secondsLeft <= TURN_SECONDS);

    // Away again. The server waits for Ana, because there is plenty of time.
    await goAway();
    ben.send('lockIn', { round: 2, choice: missile(-2) });
    await comeBack();
    A.equal(ben.results.length, 1);
    ana.send('lockIn', { round: 2, choice: missile(-1.2) });
    await until('both heard round 2', () => ana.results.length && ben.results.length === 2);
    A.deepEqual(ana.results[0], ben.results[1]);
  });

  test('the match goes on with default moves while a player is away', async (t) => {
    const { ana, ben, room, goAway, comeBack } = await onBadInternet(t);
    // Rounds of about half a second from the second one on.
    room.secondMs = 12;
    for (const phone of [ana, ben]) phone.send('lockIn', { round: 1, choice: missile() });
    await until('round 1 is over', () => ben.results.length);
    await goAway();
    await until('two more rounds are over', () => ben.results.length >= 3);
    A.deepEqual(ben.results[2]!.choices[0], DEFAULT_CHOICE);
    room.secondMs = 1000;
    await until('the next round waits longer', () => ben.results.length >= 4);
    await comeBack();
    A.deepEqual(ana.starts[0]!.last, ben.results.at(-1));
    A.deepEqual(ana.starts[0]!.state, ben.state);
  });

  test('a phone that missed the end hears it when it is back', async (t) => {
    const { ana, ben, room, goAway, comeBack } = await onBadInternet(t);
    const { matchId } = ana.starts[0]!;
    // Rounds of about half a second while Ana goes away, and then as fast as possible.
    // Nobody chooses, so the rising slag ends it.
    room.secondMs = 12;
    for (const phone of [ana, ben]) phone.send('lockIn', { round: 1, choice: { ...DEFAULT_CHOICE } });
    await until('round 1 is over', () => ben.results.length);
    await goAway();
    room.secondMs = 1;
    await until('the match is over', () => ben.overs.length, 20_000);
    await comeBack();
    await until('Ana heard the end', () => ana.overs.length);
    A.deepEqual(
      ana.heard.map((m) => m.type),
      ['turnResult', 'matchOver'],
    );
    A.deepEqual(ana.results[0], ben.results.at(-1));
    A.deepEqual(ana.overs, ben.overs);
    A.equal(ana.overs[0]!.matchId, matchId);
  });
});

/* ---- saving ---- */
const ANA = '00000000-0000-4000-8000-000000000001',
  BEN = '00000000-0000-4000-8000-000000000002';

/** A pretend Supabase that knows two logins. It refuses the first save. */
async function pretendSupabase(t: TestContext) {
  const logins: Record<string, string> = { 'Bearer ana.login': ANA, 'Bearer ben.login': BEN };
  const saved: { table: string; rows: unknown }[] = [];
  let saves = 0,
    checks = 0;
  const supabase = createServer(async (request, response) => {
    let body = '';
    for await (const part of request) body += part;
    if (request.headers.apikey !== 'test-key') return void response.writeHead(401).end();
    if (request.url === '/auth/v1/user') {
      checks++;
      const id = logins[request.headers.authorization ?? ''];
      return void response.writeHead(id ? 200 : 401).end(JSON.stringify(id ? { id } : {}));
    }
    if (++saves === 1) return void response.writeHead(500).end();
    saved.push({ table: request.url!.split('/').pop()!, rows: JSON.parse(body) });
    response.writeHead(201).end();
  });
  await new Promise<void>((done) => supabase.listen(0, '127.0.0.1', done));
  process.env.SUPABASE_URL = `http://127.0.0.1:${(supabase.address() as AddressInfo).port}`;
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-key';
  t.mock.method(console, 'error', () => {});
  t.after(() => {
    supabase.close();
    supabase.closeAllConnections();
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  });
  return { saved, checks: () => checks, saves: () => saves };
}

test('a match between two logged-in players is saved once', async (t) => {
  const supabase = await pretendSupabase(t);
  const { ana, ben, room } = await twoPhones(t);
  room.saveAgainMs = 20;
  ana.send('login', { token: 'wrong.login' });
  await until('the wrong login was checked', () => supabase.checks() === 1);
  await wait(50);
  for (let i = 0; i < 3; i++) ana.send('login', { token: 'ana.login' });
  ben.send('login', { token: 'ben.login' });
  await until('both logins were checked', () => supabase.checks() === 3);
  await wait(50);
  ana.send('login', { token: 'ana.login' });
  await wait(50);
  A.equal(supabase.checks(), 3, 'a known player is not checked again');
  A.ok(!JSON.stringify(room.state).includes(ANA));

  await start(ana, ben);
  await playToTheEnd(ana, ben);
  await until('it is saved', () => supabase.saved.length >= 2);
  await wait(100);
  const { matchId, winners, rounds } = ana.overs[0]!;
  A.deepEqual(supabase.saved, [
    { table: 'matches', rows: { id: matchId, game: 'scrapfall', rounds } },
    {
      table: 'match_players',
      rows: [ANA, BEN].map((id, seat) => ({ match_id: matchId, player_id: id, won: winners.includes(seat) })),
    },
  ]);

  // The player who walks away is saved too.
  await start(ana, ben);
  await ana.room.leave();
  await until('that is saved', () => supabase.saved.length >= 4);
  A.deepEqual(
    (supabase.saved[3]!.rows as { player_id: string; won: boolean }[]).map((row) => [row.player_id, row.won]),
    [
      [ANA, false],
      [BEN, true],
    ],
  );
});

test('nothing is saved without two different logins', async (t) => {
  const supabase = await pretendSupabase(t);
  const { ana, ben } = await twoPhones(t);
  ana.send('login', { token: 'ana.login' });
  await until('the login was checked', () => supabase.checks() === 1);
  await start(ana, ben);
  await playToTheEnd(ana, ben);

  // Playing against yourself does not count either.
  ben.send('login', { token: 'ana.login' });
  await until('the login was checked', () => supabase.checks() === 2);
  await wait(50);
  await start(ana, ben);
  await ana.room.leave();
  await until('Ben heard it', () => ben.overs.length === 2);
  await wait(100);
  A.equal(supabase.saves(), 0);
});

test('no false wins: nothing is saved when the server stops or when both players are gone', async (t) => {
  const supabase = await pretendSupabase(t);
  const games = [await twoPhones(t), await twoPhones(t)] as const;
  for (const { ana, ben } of games) {
    const before = supabase.checks();
    ana.send('login', { token: 'ana.login' });
    ben.send('login', { token: 'ben.login' });
    await until('both logins were checked', () => supabase.checks() === before + 2);
    await wait(50);
    await start(ana, ben);
  }
  const [stopping, lonely] = games;
  stopping.room.onBeforeShutdown();

  lonely.room.holdSeatMs = 100;
  for (const phone of [lonely.ana, lonely.ben]) phone.room.connection.close(4010);
  await until('both seats are free', () => lonely.room.state.players.size === 0);
  await wait(150);
  A.equal(supabase.saves(), 0);
});

test('whoever stays has to say ready again before playing somebody new', async (t) => {
  const { ana, ben, room } = await twoPhones(t);
  ana.send('ready', { ready: true });
  await until('Ana is ready', () => [...room.state.players.values()].some((p) => p.ready));
  await ben.room.leave();
  await until('Ben is gone', () => room.state.players.size === 1);
  A.ok([...room.state.players.values()].every((p) => !p.ready));
});
