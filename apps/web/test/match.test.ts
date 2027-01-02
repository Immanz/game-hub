// The phone side of an online match when messages come twice, late, or not at all.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ClientMessages, MatchStart, TurnResult } from '@game-hub/shared';
import { create } from '@game-hub/shared/scrapfall';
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
  assert.equal(match.battle.secondsLeft, 12);
});
