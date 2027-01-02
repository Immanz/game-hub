// The phone side of an online match when messages come twice, late, or not at all.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_CHOICE, type ClientMessages, type MatchStart, type TurnResult } from '@game-hub/shared';
import { create, load, turn as play, type State } from '@game-hub/shared/scrapfall';
import { Battle, ServerOpponent } from '../src/games/scrapfall/battle.ts';
import { createMatch } from '../src/hub/match.ts';

const at = (round: number) => ({ ...create(['scythe', 'volt'], 7, 0), round });
const turn = (round: number): TurnResult => ({ round, choices: [null, null], state: at(round + 1) });
const start = (round: number, last: TurnResult | null = null): MatchStart => ({
  matchId: 'm1',
  seat: 1,
  players: ['a', 'b'],
  state: at(round),
  last,
  secondsLeft: 20,
});

function setup(first = start(1)) {
  const sent: ClientMessages['lockIn'][] = [];
  const shown: number[] = [];
  let restarts = 0;
  const match = createMatch(
    first,
    (move) => sent.push(move),
    () => restarts++,
  );
  const listen = () => (match.battle.link.onTurnResult = (r) => shown.push(r.round));
  listen();
  return { match, sent, shown, listen, restarts: () => restarts };
}
const move = (round: number) => ({ round, choice: { w: 'jump' as const } });

test('a repeated result is shown once', () => {
  const { match, shown, restarts } = setup();
  match.result(turn(1));
  match.result(turn(1));
  match.result(turn(2));
  assert.deepEqual(shown, [1, 2]);
  assert.equal(restarts(), 0);
});

test('a move that may be lost is sent again after the connection is back', () => {
  const { match, sent } = setup();
  match.battle.link.lockIn(move(1));
  match.resume(start(1));
  assert.deepEqual(sent, [move(1), move(1)]);
});

test('a move is not sent again once its turn is over', () => {
  const { match, sent, shown } = setup();
  match.battle.link.lockIn(move(1));
  match.resume({ ...start(2, turn(1)), secondsLeft: 30 });
  assert.deepEqual(shown, [1], 'the missed turn is still shown');
  assert.equal(sent.length, 1);
});

test('missing two turns starts the screen again at the right round', () => {
  const { match, shown, restarts } = setup();
  const key = match.battle.key;
  match.resume(start(3, turn(2)));
  assert.equal(restarts(), 1);
  assert.notEqual(match.battle.key, key);
  assert.equal(match.battle.state.round, 3);
  assert.equal(match.battle.seat, 1);
  assert.deepEqual(shown, []);
});

test('after starting again, the next turns arrive at the new screen', () => {
  const { match, shown, listen } = setup();
  match.resume(start(3, turn(2)));
  listen();
  match.result(turn(3));
  assert.deepEqual(shown, [3]);
});

test('locking in a turn that is already over gives the result, and sends nothing', async () => {
  const { match, sent, shown } = setup(start(2, turn(1)));
  match.battle.link.lockIn(move(1));
  await new Promise((done) => setTimeout(done, 5));
  assert.deepEqual(shown, [1]);
  assert.deepEqual(sent, []);
});

test('a turn missed long ago is skipped, so that the clock is right', () => {
  const { match, shown, restarts } = setup();
  match.resume({ ...start(2, turn(1)), secondsLeft: 12 });
  assert.deepEqual(shown, []);
  assert.equal(restarts(), 1);
  assert.ok(Math.abs(match.battle.secondsLeft - 12) < 0.5);
});

/** A turn like the match server plays it. */
function serverTurn(state: State): TurnResult {
  const world = load(structuredClone(state)),
    choices = state.bots.map(() => ({ ...DEFAULT_CHOICE })),
    playing = play(world, choices);
  while (!playing.done) playing.step();
  return { round: state.round, choices, state: structuredClone(world.s) };
}
const soon = () => new Promise((done) => setTimeout(done, 5));
const watch = (battle: Battle) => {
  for (let i = 0; i < 900 && battle.phase !== 'plan' && battle.phase !== 'over'; i++)
    battle.update(0.1, false);
};
const screen = ({ battle: b }: ReturnType<typeof createMatch>) =>
  new Battle(b.state, new ServerOpponent(b.link), b.seat, b.secondsLeft);

test('a turn that came while the phone slept is shown, without waiting for the player', async () => {
  const { match } = setup();
  const battle = screen(match);
  const one = serverTurn(match.battle.state),
    two = serverTurn(one.state);
  void battle.lockIn();
  match.result(one);
  await soon();
  assert.equal(battle.phase, 'reveal');
  match.result(two); // The phone still shows round 1.
  watch(battle);
  await soon();
  assert.equal(battle.phase, 'reveal', 'round 2 follows by itself');
  watch(battle);
  assert.deepEqual(battle.world.s, two.state);
});

test('a turn that came before the game was downloaded is not lost', async () => {
  const { match } = setup();
  const one = serverTurn(match.battle.state);
  match.result(one);
  const battle = screen(match);
  await soon();
  assert.equal(battle.phase, 'reveal');
});

test('the clock counts the time that passed while loading or sleeping', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1e6 });
  const { match } = setup();
  t.mock.timers.tick(9000);
  assert.equal(match.battle.secondsLeft, 11);
  const battle = screen(match);
  void battle.lockIn();
  match.result(serverTurn(match.battle.state));
  await new Promise((done) => setImmediate(done));
  t.mock.timers.tick(25_000);
  watch(battle);
  battle.update(0, false);
  assert.ok(battle.hud.seconds < 20, `shows ${battle.hud.seconds}`);
});
