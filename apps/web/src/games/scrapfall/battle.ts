// The flow of a battle: choosing, locking in, playing the turn and finishing.
// It knows nothing about drawing, so Phaser and the buttons both read from here.
import { BOTS, DT, WEAPONS, W, arsenal, load, pick, preview, turn } from '@game-hub/shared/scrapfall';
import type {
  Choice,
  GameEvent,
  Level,
  Preview,
  State,
  Turn,
  WeaponKey,
  World,
} from '@game-hub/shared/scrapfall';
import { SHOW_SECONDS, TURN_SECONDS } from '@game-hub/shared';
import type { ClientMessages, TurnResult } from '@game-hub/shared';

/** Everyone's moves for a turn. A match server also sends the battle after them. */
export type Reveal = { choices: (Choice | null)[]; state?: State; arrivedAt?: number };

/** Where the other player's moves come from: the computer, or a match server. */
export interface Opponent {
  /** Start hearing from the server. early is called when a turn was played before you locked in. */
  listen?(early: () => void): void;
  /** Called when a turn begins, before you choose. */
  begin(world: World): void;
  /** Hands over everyone's moves once yours is locked in. */
  reveal(mine: Choice): Promise<Reveal>;
}

export class ComputerOpponent implements Opponent {
  private moves: (Choice | null)[] = [];
  private level: Level;
  private seat: number;
  constructor(level: Level, seat = 0) {
    this.level = level;
    this.seat = seat;
  }
  // The computer decides before you do, so it can never react to your move.
  begin(world: World) {
    this.moves = world.s.bots.map((bot, i) =>
      i !== this.seat && bot.alive ? pick(world, i, this.level) : null,
    );
  }
  async reveal(mine: Choice) {
    return { choices: this.moves.map((move, i) => (i === this.seat ? mine : move)) };
  }
}

/** The line to a match server. The hub has the real one, and mock.ts a pretend one. */
export interface MatchLink {
  lockIn(message: ClientMessages['lockIn']): void;
  /** arrivedAt is for a result that had to wait for the screen. */
  onTurnResult: (result: TurnResult, arrivedAt?: number) => void;
  /** The screen is ready for the result of this round. It may have arrived already. */
  onBegin?(round: number): void;
}

export class ServerOpponent implements Opponent {
  private link: MatchLink;
  /** The round we still need a result for, or 0 when we have it. */
  private round = 0;
  private waiting: ((reveal: Reveal) => void) | null = null;
  private result: Reveal | null = null;
  constructor(link: MatchLink) {
    this.link = link;
  }
  listen(early: () => void) {
    this.link.onTurnResult = ({ round, choices, state }, arrivedAt = Date.now()) => {
      // Bad internet can deliver a result twice or late. Only the round being played counts.
      if (round !== this.round) return;
      this.round = 0;
      if (this.waiting) {
        this.waiting({ choices, state, arrivedAt });
        this.waiting = null;
      } else {
        // The server's time ran out before we locked in, for example while the phone was asleep.
        this.result = { choices, state, arrivedAt };
        early();
      }
    };
    if (this.round) this.link.onBegin?.(this.round);
  }
  begin(world: World) {
    this.round = world.s.round;
    this.result = null;
    this.link.onBegin?.(this.round);
  }
  async reveal(mine: Choice) {
    // Already played: there is nothing left to send.
    if (this.result) return this.result;
    return new Promise<Reveal>((resolve) => {
      this.waiting = resolve;
      this.link.lockIn({ round: this.round, choice: mine });
    });
  }
}

export type Phase = 'plan' | 'waiting' | 'reveal' | 'play' | 'over';
export type Hud = {
  phase: Phase;
  round: number;
  seconds: number;
  weapon: WeaponKey;
  message: string;
  strike: boolean;
  /** Yours first. seat is the bot's place in the battle, and in the hub's list of players. */
  bots: { seat: number; name: string; hp: number; max: number }[];
  moves: { key: WeaponKey; name: string; wait: number }[];
  winners: number[] | null;
};

/** How far to drag for full power, in screen pixels. */
const FULL_DRAG = 130;

export class Battle {
  readonly world: World;
  /** Which bot is yours. */
  readonly seat: number;
  phase: Phase = 'plan';
  weapon: WeaponKey = 'missile';
  aim: { x: number; y: number };
  running: Turn | null = null;
  choices: (Choice | null)[] = [];
  onChange: () => void = () => {};
  onEvent: (event: GameEvent) => void = () => {};
  onReveal: () => void = () => {};
  /** The server's ground is different from ours, so it has to be painted again. */
  onNewGround: () => void = () => {};

  private opponent: Opponent;
  private truth: State | null = null;
  private clock = TURN_SECONDS;
  /** Online, the time when the turn ends. The server's clock goes on while the phone sleeps. */
  private endsAt: number | null = null;
  /** When the server's answer came. Its clock for the next turn started then. */
  private arrivedAt = 0;
  private hold = 0;
  private spare = 0;
  private heard = 0;
  private note = '';
  private dealt = 0;
  private took = 0;
  private guide: Preview | null = null;

  /** secondsLeft is only for online matches: what is left of the first turn. */
  constructor(state: State, opponent: Opponent, seat = 0, secondsLeft?: number) {
    this.world = load(structuredClone(state));
    this.opponent = opponent;
    this.seat = seat;
    this.aim = { x: this.me.x < W / 2 ? 70 : -70, y: -70 };
    if (secondsLeft !== undefined) {
      this.clock = secondsLeft;
      this.endsAt = Date.now() + secondsLeft * 1000;
    }
    opponent.begin(this.world);
    this.listen();
  }

  /** Hear from the server. Safe to call again: the battle that called last gets the results. */
  listen() {
    this.opponent.listen?.(() => void this.lockIn());
  }

  get me() {
    return this.world.s.bots[this.seat]!;
  }

  /** The current aim as an angle and a power from 0 to 1. */
  get shot() {
    const power = Math.hypot(this.aim.x, this.aim.y) / FULL_DRAG;
    return { a: Math.atan2(this.aim.y, this.aim.x), p: Math.max(0.08, Math.min(1, power)) };
  }

  /** The dotted path. Bots with better aim see more of it. */
  get path(): Preview {
    if (this.guide) return this.guide;
    const { a, p } = this.shot,
      weapon = WEAPONS[this.weapon];
    const full = preview(this.world, this.seat, this.weapon, a, p, 3);
    const dots =
      weapon.kind === 'ghosts'
        ? 5
        : Math.round((weapon.kind === 'rail' ? 0.5 : 1) * (7 + BOTS[this.me.id].acc * 17));
    return (this.guide = {
      ...full,
      pts: full.pts.slice(0, dots),
      end: full.pts.length <= dots ? full.end : null,
    });
  }

  turnAim(dx: number, dy: number) {
    if (this.phase !== 'plan' || !WEAPONS[this.weapon].aim) return;
    const x = this.aim.x + dx,
      y = this.aim.y + dy,
      limit = Math.min(1, FULL_DRAG / (Math.hypot(x, y) || 1));
    this.aim = { x: x * limit, y: y * limit };
    this.guide = null;
  }

  /** For the keyboard: change the angle (radians) and the power (pixels of drag). */
  nudgeAim(angle: number, power: number) {
    const length = Math.max(11, Math.min(FULL_DRAG, Math.hypot(this.aim.x, this.aim.y) + power));
    const a = Math.atan2(this.aim.y, this.aim.x) + angle;
    this.turnAim(Math.cos(a) * length - this.aim.x, Math.sin(a) * length - this.aim.y);
  }

  choose(key: WeaponKey) {
    const slot = arsenal(this.me.id).indexOf(key);
    if (this.phase !== 'plan' || slot < 0 || this.me.cd[slot]) return;
    this.weapon = key;
    this.guide = null;
    this.note = '';
    this.onChange();
  }

  async lockIn() {
    if (this.phase !== 'plan') return;
    this.phase = 'waiting';
    this.onChange();
    const { choices, state, arrivedAt } = await this.opponent.reveal({
      w: this.weapon,
      ...(WEAPONS[this.weapon].aim ? this.shot : {}),
    });
    this.choices = choices;
    this.truth = state ?? null;
    this.arrivedAt = arrivedAt ?? Date.now();
    this.phase = 'reveal';
    this.hold = 0.85;
    this.onReveal();
    this.onChange();
  }

  /** Move time forward. busy means explosions are still on screen. */
  update(seconds: number, busy: boolean) {
    if (this.phase === 'plan') {
      const before = Math.ceil(this.clock);
      this.clock = this.endsAt === null ? this.clock - seconds : (this.endsAt - Date.now()) / 1000;
      // A bot that is out has nothing to choose, so it never keeps the others waiting.
      if (this.clock <= 0 || !this.me.alive) void this.lockIn();
      else if (Math.ceil(this.clock) !== before) this.onChange();
    } else if (this.phase === 'reveal') {
      this.hold -= seconds;
      if (this.hold > 0) return;
      this.running = turn(this.world, this.choices);
      this.heard = this.spare = this.dealt = this.took = 0;
      this.phase = 'play';
      this.onChange();
    } else if (this.phase === 'play' && this.running) {
      this.spare += seconds;
      while (this.spare >= DT && !this.running.done) {
        this.running.step();
        this.spare -= DT;
      }
      for (; this.heard < this.running.events.length; this.heard++)
        this.hear(this.running.events[this.heard]!);
      if (this.running.done && !busy) this.endTurn();
    }
  }

  private hear(event: GameEvent) {
    if (event.type === 'hurt') {
      if (event.i !== this.seat) this.dealt += event.n;
      else this.took += event.n;
    }
    this.onEvent(event);
    if (event.type === 'hurt' || event.type === 'crate' || event.type === 'sink' || event.type === 'lost')
      this.onChange();
  }

  /** Replace our battle with the server's. Our own turn was only the animation. */
  private adopt(state: State) {
    const { world } = this,
      newGround = JSON.stringify(world.s.craters) !== JSON.stringify(state.craters);
    Object.assign(world.s, structuredClone(state));
    if (!newGround) return;
    world.grid.set(load(state).grid);
    this.onNewGround();
  }

  private endTurn() {
    const watched = this.running?.t ?? 0;
    this.running = null;
    this.guide = null;
    if (this.truth) this.adopt(this.truth);
    this.truth = null;
    if (this.world.s.winners) {
      this.phase = 'over';
    } else {
      this.phase = 'plan';
      this.clock = TURN_SECONDS;
      if (this.endsAt !== null) {
        // If the phone slept while showing the turn, there is less time left.
        const serverEnd = this.arrivedAt + (watched + SHOW_SECONDS + TURN_SECONDS) * 1000;
        this.endsAt = Math.min(Date.now() + TURN_SECONDS * 1000, serverEnd);
      }
      if (this.me.cd[arsenal(this.me.id).indexOf(this.weapon)]) this.weapon = 'missile';
      this.note =
        [this.dealt && `You dealt ${this.dealt} damage.`, this.took && `You took ${this.took}.`]
          .filter(Boolean)
          .join(' ') || 'Nobody was hit.';
      this.opponent.begin(this.world);
    }
    this.onChange();
  }

  get hud(): Hud {
    const s = this.world.s,
      weapon = WEAPONS[this.weapon];
    const help = `${weapon.name}: ${weapon.text} ${weapon.aim ? 'Drag to aim.' : 'No aiming needed.'}`;
    const messages: Record<Phase, string> = {
      plan: this.note ? `${this.note} Your move.` : help,
      waiting: 'Locked in. Waiting for your rival.',
      reveal: 'Both fire at once!',
      play: 'Both fire at once!',
      over: '',
    };
    return {
      phase: this.phase,
      round: s.round,
      seconds: Math.max(0, Math.ceil(this.clock)),
      weapon: this.weapon,
      message: messages[this.phase],
      strike: s.strike !== null && this.phase === 'plan',
      bots: s.bots
        .map((bot, seat) => ({
          seat,
          name: BOTS[bot.id].name,
          hp: bot.alive ? bot.hp : 0,
          max: BOTS[bot.id].hp,
        }))
        .sort((a, b) => Number(b.seat === this.seat) - Number(a.seat === this.seat)),
      moves: arsenal(this.me.id).map((key, i) => ({
        key,
        name: WEAPONS[key].name,
        wait: this.me.cd[i] ?? 0,
      })),
      winners: s.winners,
    };
  }
}
