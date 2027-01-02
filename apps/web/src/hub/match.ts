// One online match, seen from this phone. It keeps the battle screen in step with the match server when
// messages arrive twice, late, or not at all. No React and no browser page in here, so tests can run it.
import { TURN_SECONDS, type ClientMessages, type MatchOver, type MatchStart } from '@game-hub/shared';
import type { TurnResult } from '@game-hub/shared';
import type { State } from '@game-hub/shared/scrapfall';

type Move = ClientMessages['lockIn'];

/** What the battle screen needs. A new `key` means: start the screen again from `state`. */
export type BattleStart = {
  key: string;
  matchId: string;
  seat: number;
  players: string[];
  state: State;
  secondsLeft: number;
  link: { lockIn(move: Move): void; onTurnResult: (result: TurnResult) => void };
};

/** After a restart nobody tells us the time left, so choose quickly. The server has the last word. */
const HURRY = TURN_SECONDS / 2;

export function createMatch(first: MatchStart, send: (move: Move) => void, onRestart: () => void) {
  let restarts = 0;
  /** The round the screen is playing or choosing for. */
  let round = first.state.round;
  let newest: TurnResult | null = first.last;
  /** The move the server may not have yet. */
  let pending: Move | null = null;

  const begin = (state: State, secondsLeft: number): BattleStart => ({
    key: `${first.matchId}:${restarts}`,
    matchId: first.matchId,
    seat: first.seat,
    players: first.players,
    state,
    secondsLeft,
    link: {
      lockIn(move) {
        // This turn is already over, for example because the phone was asleep.
        if (newest && newest.round === move.round)
          return void setTimeout(() => battle.link.onTurnResult(newest!));
        if (newest && newest.round > move.round) return restart(newest.state, HURRY);
        pending = move;
        send(move);
      },
      onTurnResult() {},
    },
  });
  let battle = begin(first.state, first.secondsLeft);

  /** The screen missed a turn, so there is no way to animate to where we are now. */
  function restart(state: State, secondsLeft: number) {
    restarts++;
    round = state.round;
    pending = null;
    battle = begin(state, secondsLeft);
    onRestart();
  }

  function result(turn: TurnResult) {
    if (newest && turn.round <= newest.round) return;
    newest = turn;
    if (turn.round > round) return restart(turn.state, HURRY);
    round = turn.round + 1;
    pending = null;
    battle.link.onTurnResult(turn);
  }

  return {
    id: first.matchId,
    get battle() {
      return battle;
    },
    /** How it ended. Empty while it is still going on. */
    over: null as MatchOver | null,
    result,
    /** The connection is back, and the server tells where the match is now. */
    resume(now: MatchStart) {
      const missed = now.last && now.last.round > (newest?.round ?? 0);
      if (missed && now.secondsLeft < TURN_SECONDS) {
        // Time is already running, so go straight to choosing. Watching first would show a wrong clock.
        newest = now.last;
        return restart(now.state, now.secondsLeft);
      }
      if (now.last) result(now.last);
      if (now.state.round > round) restart(now.state, now.secondsLeft);
      else if (pending?.round === now.state.round) send(pending);
    },
  };
}
export type Match = ReturnType<typeof createMatch>;
