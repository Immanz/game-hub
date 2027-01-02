// Plays whole Scrapfall battles without drawing them, against the computer and a pretend match server.
import test from 'node:test';
import A from 'node:assert/strict';
import { DEFAULT_CHOICE, TURN_SECONDS, type TurnResult } from '@game-hub/shared';
import { arsenal, create, load, turn } from '@game-hub/shared/scrapfall';
import type { Choice, State } from '@game-hub/shared/scrapfall';
import { Battle, ComputerOpponent, ServerOpponent, type MatchLink } from '../src/games/scrapfall/battle.ts';
import { MockServer } from '../src/games/scrapfall/mock.ts';

/** A copy made the way the internet makes one: as text. */
const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const arena = (seed = 7) => create(['cinder', 'volt'], seed, 0);
/** Let promises and timers of 0 ms finish. */
const settle = () => new Promise((done) => setTimeout(done, 2));

/** Two phones, and a server that answers once both have locked in. */
class Server {
  world;
  moves: (Choice | null)[] = [null, null];
  last: TurnResult | null = null;
  sent: { seat: number; round: number }[] = [];
  links: MatchLink[];
  constructor(state: State) {
    this.world = load(copy(state));
    this.links = [0, 1].map((seat) => ({
      onTurnResult: () => {},
      lockIn: ({ round, choice }) => {
        this.sent.push({ seat, round });
        if (round !== this.world.s.round) return;
        this.moves[seat] ??= copy(choice);
        if (this.moves.every(Boolean)) this.play();
      },
    }));
  }
  play() {
    const { round } = this.world.s,
      choices = this.moves.map((move) => move ?? DEFAULT_CHOICE);
    const playing = turn(this.world, choices);
    while (!playing.done) playing.step();
    this.moves = [null, null];
    this.last = copy({ round, choices, state: this.world.s });
    this.send(this.last);
  }
  send(result: TurnResult) {
    for (const link of this.links) link.onTurnResult(copy(result));
  }
  phone(seat: number, secondsLeft = TURN_SECONDS) {
    return new Battle(this.world.s, new ServerOpponent(this.links[seat]!), seat, secondsLeft);
  }
}

/** Show the turn that was just revealed, until the next one begins or the battle ends. */
async function watch(battle: Battle) {
  await settle();
  A.equal(battle.phase, 'reveal');
  for (let i = 0; battle.phase === 'reveal' || battle.phase === 'play'; i++) {
    A.ok(i < 5000, 'The turn never ended');
    battle.update(0.05, false);
  }
}

/** Something different every turn, aimed at the other side. */
function choose(battle: Battle, turnNumber: number) {
  battle.choose(arsenal(battle.me.id)[1 + (turnNumber % 3)]!);
  battle.nudgeAim(((turnNumber % 5) - 2) * 0.1, (turnNumber % 4) * 15);
}

test('a practice battle runs to the end', async () => {
  const battle = new Battle(arena(), new ComputerOpponent('rookie'));
  for (let i = 0; battle.phase !== 'over'; i++) {
    A.ok(i < 40, 'The battle never ended');
    choose(battle, i);
    void battle.lockIn();
    await watch(battle);
  }
  A.ok(battle.hud.winners);
});

test('the clock of a practice battle only runs while it is shown', (t) => {
  t.mock.timers.enable({ apis: ['Date'] });
  const battle = new Battle(arena(), new ComputerOpponent('rookie'));
  t.mock.timers.tick(60_000);
  battle.update(0.05, false);
  A.equal(battle.phase, 'plan');
  A.equal(battle.hud.seconds, TURN_SECONDS);
});

test('the computer can sit in either seat', async () => {
  const opponent = new ComputerOpponent('rookie', 1);
  opponent.begin(load(arena()));
  const mine: Choice = { w: 'jump', a: -1, p: 0.5 };
  const { choices } = await opponent.reveal(mine);
  A.ok(choices[0]);
  A.equal(choices[1], mine);
});

test('the second player sees their own bot first', () => {
  const state = arena();
  state.bots[1]!.hp = 50;
  const [first, second] = [0, 1].map((seat) => new Server(state).phone(seat)) as [Battle, Battle];
  A.equal(first.me.id, 'cinder');
  A.equal(second.me.id, 'volt');
  const order = (battle: Battle) => battle.hud.bots.map((bot) => bot.seat);
  A.deepEqual(order(first), [0, 1]);
  A.deepEqual(order(second), [1, 0]);
  A.equal(second.hud.bots[0]!.hp, 50);
  A.deepEqual(
    second.hud.moves.map((move) => move.key),
    arsenal('volt'),
  );
  // Both aim at each other, and the dotted path starts at your own bot.
  A.ok(first.aim.x * second.aim.x < 0);
  A.ok(Math.abs(second.path.pts[0]![0] - second.me.x) < 60);
});

test('each player reads about their own damage', async () => {
  const server = new Server(arena(8)),
    phones = [server.phone(0), server.phone(1)],
    full = server.world.s.bots[1]!.hp;
  // A shot that hits from the first player, and a tiny hop from the second.
  server.moves[0] = { w: 'missile', a: -0.768, p: 0.825 };
  server.play();
  const damage = full - server.world.s.bots[1]!.hp;
  A.ok(damage > 0);
  for (const phone of phones) await watch(phone);
  A.equal(phones[0]!.hud.message, `You dealt ${damage} damage. Your move.`);
  A.equal(phones[1]!.hud.message, `You took ${damage}. Your move.`);
});

test('both phones match the server after every turn of whole matches', async () => {
  for (const seed of [7, 21, 99]) {
    const server = new Server(arena(seed)),
      phones = [server.phone(0), server.phone(1)];
    for (let i = 0; !server.world.s.winners; i++) {
      A.ok(i < 40, 'The match never ended');
      for (const phone of phones) {
        choose(phone, i + phone.seat);
        void phone.lockIn();
      }
      for (const phone of phones) {
        await watch(phone);
        A.deepEqual(copy(phone.world.s), copy(server.world.s));
        A.deepEqual(phone.world.grid, server.world.grid);
      }
    }
    for (const phone of phones) {
      A.equal(phone.phase, 'over');
      A.deepEqual(phone.hud.winners, server.world.s.winners);
    }
  }
});

test("the server's battle wins when the phone calculates something else", async () => {
  const state = arena(),
    server = new MockServer(state, 'rookie', true, 0),
    battle = new Battle(state, new ServerOpponent(server));
  let painted = 0,
    result: TurnResult | null = null;
  battle.onNewGround = () => painted++;
  const hear = server.onTurnResult;
  server.onTurnResult = (r) => {
    result = copy(r);
    hear(r);
  };
  void battle.lockIn();
  await watch(battle);
  A.equal(painted, 1);
  A.deepEqual(copy(battle.world.s), result!.state);
});

test('a result that comes before you lock in is played straight away', async () => {
  const server = new Server(arena()),
    phone = server.phone(1);
  server.play();
  await watch(phone);
  A.deepEqual(copy(phone.world.s), copy(server.world.s));
  A.equal(phone.phase, 'plan');
  A.equal(phone.hud.round, 2);
  A.deepEqual(server.sent, [], 'There was nothing left to send');
  // The next turn works as usual.
  void phone.lockIn();
  server.play();
  await watch(phone);
  A.equal(phone.hud.round, 3);
});

test('waiting for a slow rival never gives up', async () => {
  const server = new Server(arena()),
    phone = server.phone(0);
  void phone.lockIn();
  for (let i = 0; i < 100; i++) phone.update(60, false);
  await settle();
  A.equal(phone.hud.message, 'Locked in. Waiting for your rival.');
  server.play();
  await watch(phone);
  A.equal(phone.hud.round, 2);
});

test('repeated, old and future results are ignored', async () => {
  const server = new Server(arena()),
    phone = server.phone(0);
  server.play();
  const first = server.last!;
  server.send(first);
  await settle();
  phone.update(1, false);
  A.equal(phone.phase, 'play');
  server.send(first);
  await watchRest(phone);
  A.equal(phone.hud.round, 2);

  server.send(first);
  server.send({ ...first, round: 3 });
  await settle();
  A.equal(phone.phase, 'plan');
  void phone.lockIn();
  server.send(first);
  await settle();
  A.equal(phone.phase, 'waiting');
});

async function watchRest(battle: Battle) {
  for (let i = 0; battle.phase === 'play'; i++) {
    A.ok(i < 5000, 'The turn never ended');
    battle.update(0.05, false);
  }
  await settle();
}

test('coming back during a match, and the clock while the phone sleeps', async (t) => {
  const server = new Server(arena());
  server.play();
  server.play();
  t.mock.timers.enable({ apis: ['Date'] });
  const phone = server.phone(1, 12);
  A.equal(phone.hud.round, 3);
  A.equal(phone.hud.seconds, 12);
  A.deepEqual(phone.world.grid, server.world.grid);
  // The screen stood still for 5 seconds, but the server's clock did not.
  t.mock.timers.tick(5000);
  phone.update(0.05, false);
  A.equal(phone.hud.seconds, 7);
  t.mock.timers.tick(3_600_000);
  phone.update(3600, false);
  A.equal(phone.phase, 'waiting');
  A.deepEqual(server.sent, [{ seat: 1, round: 3 }]);
  server.play();
  await watch(phone);
  A.deepEqual(copy(phone.world.s), copy(server.world.s));
  A.equal(phone.hud.seconds, TURN_SECONDS);
});

test('the battle and the results it is given are never changed', async () => {
  const state = arena(),
    before = copy(state),
    server = new Server(state),
    link = server.links[0]!,
    phone = new Battle(state, new ServerOpponent(link), 0, TURN_SECONDS);
  server.play();
  const second = server.last!,
    kept = copy(second);
  // Hand over the very same object instead of a copy.
  const other = new Battle(state, new ServerOpponent(link), 0, TURN_SECONDS);
  link.onTurnResult(second);
  await watch(phone);
  await watch(other);
  void other.lockIn();
  server.play();
  await watch(other);
  A.deepEqual(state, before);
  A.deepEqual(second, kept);
});

test('a bot that is out does not stop the match', async () => {
  const state = create(['cinder', 'volt', 'wraith'], 7, 0);
  Object.assign(state.bots[0]!, { alive: false, hp: 0, out: 1 });
  const battle = new Battle(state, new ComputerOpponent('rookie'));
  battle.update(0.05, false);
  await watch(battle);
  A.equal(battle.hud.round, 2);
});

test('only the battle that listened last gets the results', async () => {
  const server = new Server(arena()),
    shown = server.phone(0),
    thrownAway = server.phone(0);
  shown.listen();
  server.play();
  await watch(shown);
  A.equal(shown.hud.round, 2);
  A.equal(thrownAway.phase, 'plan');
});
