// One match between the players of a room: who chose what, and the battle so far.
// No Colyseus and no clock in here. The room decides when a turn has to be played.
import { randomInt, randomUUID } from 'node:crypto';
import { DEFAULT_CHOICE, type MatchOver, type TurnResult } from '@game-hub/shared';
import { arsenal, create, load, turn, type BotId, type Choice, type State } from '@game-hub/shared/scrapfall';

/** The first version has one arena, as planned. */
const ARENA = 0;

/** A copy made the way the internet makes one, so server and phones hold exactly the same numbers. */
const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

export class Match {
  readonly id = randomUUID();
  /** Room ids (sessionId), in the same order as state.bots. */
  readonly players: string[];
  state: State;
  last: TurnResult | null = null;
  /** Set once, when the match has ended. */
  over: MatchOver | null = null;
  /** Secret until the turn is played. Never log or send these on their own. */
  private choices: (Choice | null)[];

  constructor(players: string[], bots: BotId[]) {
    this.players = players;
    this.state = copy(create(bots, randomInt(2 ** 31), ARENA));
    this.choices = bots.map(() => null);
  }

  /** Lock in a move. Only the first good one of each round counts. Says whether this one did. */
  choose(seat: number, round: unknown, wanted: unknown): boolean {
    const bot = this.state.bots[seat];
    if (this.over || round !== this.state.round || !bot?.alive || this.choices[seat]) return false;
    const choice = cleanChoice(wanted);
    if (!choice || bot.cd[arsenal(bot.id).indexOf(choice.w)] !== 0) return false;
    this.choices[seat] = choice;
    return true;
  }

  get everyoneChose() {
    return this.state.bots.every((bot, seat) => !bot.alive || this.choices[seat]);
  }

  /** Play the turn. Whoever did not choose gets the default move. Gives the length of the turn in seconds. */
  play(): number {
    const { round } = this.state;
    const choices = this.state.bots.map((bot, seat) =>
      bot.alive ? (this.choices[seat] ?? { ...DEFAULT_CHOICE }) : null,
    );
    const world = load(this.state);
    const playing = turn(world, choices);
    while (!playing.done) playing.step();
    this.state = copy(world.s);
    this.last = { round, choices, state: this.state };
    this.choices = choices.map(() => null);
    if (this.state.winners) this.end(this.state.winners, false);
    return playing.t;
  }

  /** End the match. The round number already points at the next round, so the finished ones are one less. */
  end(winners: number[], left: boolean) {
    this.over ??= { matchId: this.id, winners, rounds: this.state.round - 1, left };
  }
}

/** Never trust what a phone sends. Gives a new object with only the parts we know, or null. */
function cleanChoice(wanted: unknown): Choice | null {
  if (typeof wanted !== 'object' || wanted === null) return null;
  const { w, a, p } = wanted as Record<string, unknown>;
  const good = (n: unknown) => n === undefined || Number.isFinite(n);
  if (typeof w !== 'string' || !good(a) || !good(p)) return null;
  return {
    // Whether this bot has the weapon is checked with its cooldown.
    w: w as Choice['w'],
    ...(a !== undefined && { a: a as number }),
    ...(p !== undefined && { p: Math.max(0, Math.min(1, p as number)) }),
  };
}
