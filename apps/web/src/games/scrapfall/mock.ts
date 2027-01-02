// A pretend match server, for trying online turns before the real one exists. It only runs while
// developing: open /scrapfall?mock=1, or /scrapfall?mock=drift to make it disagree with the phone.
import { load, pick, turn } from '@game-hub/shared/scrapfall';
import type { Choice, Level, State, World } from '@game-hub/shared/scrapfall';
import type { ClientMessages, ServerMessages } from '@game-hub/shared';
import type { MatchLink } from './battle.ts';

type TurnResult = ServerMessages['turnResult'];

/** The same arena every time. */
export const MOCK_SEED = 7;
/** How long an answer takes, in milliseconds. This is the slow internet from docs/bad-internet.md. */
const DELAY = 400;

/** What the address asks for. Always null in the app that players get. */
export function mockMode(search: string): 'same' | 'drift' | null {
  const mock = new URLSearchParams(search).get('mock');
  return mock === 'drift' ? 'drift' : mock === '1' ? 'same' : null;
}

/** A copy made the way the internet makes one: as text. */
const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

export class MockServer implements MatchLink {
  onTurnResult: (result: TurnResult) => void = () => {};
  private world: World;
  private level: Level;
  private drift: boolean;
  private delay: number;
  private rival: Choice | null = null;
  private last: TurnResult | null = null;

  constructor(state: State, level: Level, drift = false, delay = DELAY) {
    this.world = load(copy(state));
    this.level = level;
    this.drift = drift;
    this.delay = delay;
    this.rival = pick(this.world, 1, level);
  }

  lockIn({ round, choice }: ClientMessages['lockIn']) {
    // The same move again: send the same answer, and do not play the turn twice.
    if (round === this.last?.round) return this.send(this.last);
    if (round !== this.world.s.round || this.world.s.winners) return;
    const choices = [copy(choice), this.rival];
    const playing = turn(this.world, choices);
    while (!playing.done) playing.step();
    if (this.drift) this.disagree(round);
    this.last = copy({ round, choices, state: this.world.s });
    this.rival = this.world.s.winners ? null : pick(this.world, 1, this.level);
    this.send(this.last);
    this.send(this.last); // Bad internet can deliver a message twice.
  }

  private send(result: TurnResult) {
    setTimeout(() => this.onTurnResult(copy(result)), this.delay);
  }

  /** Change the battle in a way the phone cannot guess, to prove that the server's version wins. */
  private disagree(round: number) {
    const { s } = this.world,
      rival = s.bots[1]!;
    if (rival.alive) rival.hp = Math.max(1, rival.hp - 5);
    if (round === 1) s.craters.unshift([480, 300, 40]);
    this.world = load(s);
  }
}
