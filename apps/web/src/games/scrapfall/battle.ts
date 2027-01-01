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
import { TURN_SECONDS } from '@game-hub/shared';

/** Where the other player's moves come from: the computer now, the match server in week 2. */
export interface Opponent {
  /** Called when a turn begins, before you choose. */
  begin(world: World): void;
  /** Hands over everyone's moves once yours is locked in. */
  reveal(mine: Choice): Promise<(Choice | null)[]>;
}

export class ComputerOpponent implements Opponent {
  private moves: (Choice | null)[] = [];
  private level: Level;
  constructor(level: Level) {
    this.level = level;
  }
  // The computer decides before you do, so it can never react to your move.
  begin(world: World) {
    this.moves = world.s.bots.map((bot, i) => (i && bot.alive ? pick(world, i, this.level) : null));
  }
  async reveal(mine: Choice) {
    return [mine, ...this.moves.slice(1)];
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
  bots: { name: string; hp: number; max: number }[];
  moves: { key: WeaponKey; name: string; wait: number }[];
  winners: number[] | null;
};

/** How far to drag for full power, in screen pixels. */
const FULL_DRAG = 130;

export class Battle {
  readonly world: World;
  phase: Phase = 'plan';
  weapon: WeaponKey = 'missile';
  aim: { x: number; y: number };
  running: Turn | null = null;
  choices: (Choice | null)[] = [];
  onChange: () => void = () => {};
  onEvent: (event: GameEvent) => void = () => {};
  onReveal: () => void = () => {};

  private opponent: Opponent;
  private clock = TURN_SECONDS;
  private hold = 0;
  private spare = 0;
  private heard = 0;
  private note = '';
  private dealt = 0;
  private took = 0;
  private guide: Preview | null = null;

  constructor(state: State, opponent: Opponent) {
    this.world = load(state);
    this.opponent = opponent;
    this.aim = { x: state.bots[0]!.x < W / 2 ? 70 : -70, y: -70 };
    opponent.begin(this.world);
  }

  get me() {
    return this.world.s.bots[0]!;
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
    const full = preview(this.world, 0, this.weapon, a, p, 3);
    const dots =
      weapon.kind === 'jump'
        ? full.pts.length
        : weapon.kind === 'ghosts'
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
    this.choices = await this.opponent.reveal({
      w: this.weapon,
      ...(WEAPONS[this.weapon].aim ? this.shot : {}),
    });
    this.phase = 'reveal';
    this.hold = 0.85;
    this.onReveal();
    this.onChange();
  }

  /** Move time forward. busy means explosions are still on screen. */
  update(seconds: number, busy: boolean) {
    if (this.phase === 'plan') {
      const before = Math.ceil(this.clock);
      this.clock -= seconds;
      if (this.clock <= 0) void this.lockIn();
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
      if (event.i) this.dealt += event.n;
      else this.took += event.n;
    }
    this.onEvent(event);
    if (event.type === 'hurt' || event.type === 'crate' || event.type === 'sink' || event.type === 'lost')
      this.onChange();
  }

  private endTurn() {
    this.running = null;
    this.guide = null;
    if (this.world.s.winners) {
      this.phase = 'over';
    } else {
      this.phase = 'plan';
      this.clock = TURN_SECONDS;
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
      bots: s.bots.map((bot) => ({
        name: BOTS[bot.id].name,
        hp: bot.alive ? bot.hp : 0,
        max: BOTS[bot.id].hp,
      })),
      moves: arsenal(this.me.id).map((key, i) => ({
        key,
        name: WEAPONS[key].name,
        wait: this.me.cd[i] ?? 0,
      })),
      winners: s.winners,
    };
  }
}
