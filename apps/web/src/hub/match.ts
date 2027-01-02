// One online match, seen from this phone. It keeps the battle screen in step with the match server when
// messages arrive twice, late, or not at all. No React and no browser page in here, so tests can run it.
import {
  SHOW_SECONDS,
  TURN_SECONDS,
  type ClientMessages,
  type MatchOver,
  type MatchStart,
} from '@game-hub/shared';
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
  link: {
    lockIn(move: Move): void;
    onTurnResult: (result: TurnResult, arrivedAt?: number) => void;
    onBegin(round: number): void;
  };
};

export function createMatch(first: MatchStart, send: (move: Move) => void, onRestart: () => void) {
  let restarts = 0;
  /** The round the screen is playing or choosing for. */
  let round = first.state.round;
  let newest: TurnResult | null = first.last;
  let newestAt = Date.now();
  /** The move the server may not have yet. */
  let pending: Move | null = null;

  /** The time left after the newest turn. Showing that turn took time too, so this is a little too short. */
  const timeLeft = () => SHOW_SECONDS + TURN_SECONDS - (Date.now() - newestAt) / 1000;

  /** The screen is at this round. Give it what it missed. Later, because it may still be starting. */
  const catchUp = (link: BattleStart['link'], at: number) =>
    setTimeout(() => {
      if (!newest || newest.round < at || battle.link !== link) return;
      if (newest.round === at) link.onTurnResult(newest, newestAt);
      else restart(newest.state, timeLeft());
    });

  const begin = (state: State, seconds: number): BattleStart => {
    // Loading the game can take a while on slow internet, and the server does not wait for that.
    const endsAt = Date.now() + Math.min(TURN_SECONDS, seconds) * 1000;
    const link: BattleStart['link'] = {
      lockIn(move) {
        // This turn is already over, for example because the phone was asleep.
        if (newest && newest.round >= move.round) return void catchUp(link, move.round);
        pending = move;
        send(move);
      },
      onTurnResult() {},
      onBegin: (at) => void catchUp(link, at),
    };
    return {
      key: `${first.matchId}:${restarts}`,
      matchId: first.matchId,
      seat: first.seat,
      players: first.players,
      state,
      get secondsLeft() {
        return Math.max(1, (endsAt - Date.now()) / 1000);
      },
      link,
    };
  };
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
    newestAt = Date.now();
    if (turn.round > round) return restart(turn.state, timeLeft());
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
        newestAt = Date.now();
        return restart(now.state, now.secondsLeft);
      }
      if (now.last) result(now.last);
      if (now.state.round > round) restart(now.state, now.secondsLeft);
      else if (pending?.round === now.state.round) send(pending);
    },
  };
}
export type Match = ReturnType<typeof createMatch>;
