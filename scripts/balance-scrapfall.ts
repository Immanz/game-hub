// Checks that the bots are fair by playing many automatic battles.
// Run: pnpm balance [battles] [level] [players] [arena], for example: pnpm balance 600 pro 2 foundry
// Without an arena it takes turns between all of them.
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import {
  ARENAS,
  ARENA_IDS,
  BOTS,
  WEAPONS,
  create,
  load,
  pick,
  turn,
} from '../packages/shared/src/scrapfall/rules.ts';
import type { ArenaId, BotId, Level } from '../packages/shared/src/scrapfall/rules.ts';

type Totals = {
  battles: number;
  rounds: number;
  seconds: number;
  shared: number;
  bots: Record<string, [won: number, played: number]>;
  /** Wins of the bot that starts on the left. */
  left: number;
  longest: number;
  /** How bots were knocked out, and how often they ended a turn above the floor. */
  sunk: number;
  blown: number;
  high: number;
  stood: number;
  /** Time spent choosing, in milliseconds. */
  thinking: number;
  picks: number;
  used: Record<string, number>;
  damage: Record<string, number>;
};
type Job = { from: number; to: number; level: Level; players: number; arena?: ArenaId };

const ids = Object.keys(BOTS) as BotId[];
const empty = (): Totals => ({
  battles: 0,
  rounds: 0,
  seconds: 0,
  shared: 0,
  bots: Object.fromEntries(ids.map((id) => [id, [0, 0]])),
  left: 0,
  longest: 0,
  sunk: 0,
  blown: 0,
  high: 0,
  stood: 0,
  thinking: 0,
  picks: 0,
  used: {},
  damage: {},
});

/** Repeatable random numbers, so a run can be checked again. */
function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

function play({ from, to, level, players, arena }: Job): Totals {
  const total = empty();
  for (let k = from; k < to; k++) {
    const rnd = random(k * 7919 + 3);
    const team = ids
      .map((id) => ({ id, order: rnd() }))
      .sort((a, b) => a.order - b.order)
      .slice(0, players)
      .map((x) => x.id);
    const world = load(create(team, k + 1, arena ?? ARENA_IDS[k % ARENA_IDS.length]));
    const left = world.s.bots[0]!.x < world.s.bots[1]!.x ? 0 : 1;
    while (!world.s.winners) {
      const before = performance.now();
      const moves = world.s.bots.map((b, i) => (b.alive ? pick(world, i, level, rnd) : null));
      total.thinking += performance.now() - before;
      const t = turn(world, moves);
      while (!t.done) t.step();
      total.seconds += t.t;
      total.longest = Math.max(total.longest, t.t);
      for (const m of moves) {
        if (!m) continue;
        total.picks++;
        total.used[m.w] = (total.used[m.w] ?? 0) + 1;
      }
      for (const e of t.events) {
        if (e.type === 'sink' || e.type === 'lost') total.sunk++;
        if (e.type === 'boom') total.blown++;
        const m = e.type === 'hurt' && e.by >= 0 && e.by !== e.i && moves[e.by];
        if (m && e.type === 'hurt') total.damage[m.w] = (total.damage[m.w] ?? 0) + e.n;
      }
      for (const b of world.s.bots)
        if (b.alive) {
          total.stood++;
          if (b.y < 440) total.high++;
        }
      if (world.s.round > 80) throw new Error(`Battle ${k} never ends`);
    }
    const winners = world.s.winners;
    total.battles++;
    total.rounds += world.s.round - 1;
    if (winners.length > 1) total.shared++;
    if (winners.includes(left)) total.left += 1 / winners.length;
    team.forEach((id, i) => {
      const bot = total.bots[id]!;
      bot[1]++;
      if (winners.includes(i)) bot[0] += 1 / winners.length;
    });
  }
  return total;
}

if (!isMainThread) {
  parentPort!.postMessage(play(workerData as Job));
} else {
  const battles = Number(process.argv[2]) || 600,
    level = (process.argv[3] ?? 'pro') as Level,
    players = Number(process.argv[4]) || 2,
    arena = process.argv[5] as ArenaId | undefined;
  if (arena && !ARENAS[arena]) throw new Error(`No such arena. Choose from: ${ARENA_IDS.join(', ')}`);
  const workers = Math.max(1, Math.min(5, availableParallelism() - 2));
  const parts = await Promise.all(
    Array.from(
      { length: workers },
      (_, i) =>
        new Promise<Totals>((resolve, reject) => {
          const job: Job = {
            from: Math.floor((i * battles) / workers),
            to: Math.floor(((i + 1) * battles) / workers),
            level,
            players,
            arena,
          };
          new Worker(new URL(import.meta.url), { workerData: job })
            .on('message', resolve)
            .on('error', reject);
        }),
    ),
  );
  const all = parts.reduce((sum, part) => {
    for (const key of ['battles', 'rounds', 'seconds', 'shared', 'left', 'sunk', 'blown', 'high'] as const)
      sum[key] += part[key];
    for (const key of ['stood', 'thinking', 'picks'] as const) sum[key] += part[key];
    sum.longest = Math.max(sum.longest, part.longest);
    for (const key of ['used', 'damage'] as const)
      for (const [w, n] of Object.entries(part[key])) sum[key][w] = (sum[key][w] ?? 0) + n;
    for (const id of ids) {
      sum.bots[id]![0] += part.bots[id]![0];
      sum.bots[id]![1] += part.bots[id]![1];
    }
    return sum;
  }, empty());
  console.log(
    `${all.battles} battles, ${players} players, ${level}, ${arena ? ARENAS[arena].name : 'all arenas'}: ${(all.rounds / all.battles).toFixed(1)} rounds each, ${(all.seconds / all.rounds).toFixed(1)} seconds a turn (longest ${all.longest.toFixed(1)}), ${all.shared} shared wins`,
  );
  const share = (n: number, of: number) => `${((100 * n) / of).toFixed(0)}%`;
  console.log(
    `Left spawn wins ${((100 * all.left) / all.battles).toFixed(1)}%. Knocked out by liquid: ${share(all.sunk, all.sunk + all.blown)}. Turns ended on a platform: ${share(all.high, all.stood)}. ${(all.thinking / all.picks).toFixed(1)} ms to choose.`,
  );
  console.log(`A fair bot wins ${(100 / players).toFixed(0)}%:`);
  for (const id of ids) {
    const [won, played] = all.bots[id]!;
    console.log(`  ${BOTS[id].name.padEnd(9)} ${((100 * won) / played).toFixed(0)}%`);
  }
  console.log('Move, times used, damage each time:');
  for (const [w, n] of Object.entries(all.used).sort((a, b) => b[1] - a[1]))
    console.log(
      `  ${WEAPONS[w as keyof typeof WEAPONS].name.padEnd(13)} ${share(n, all.picks).padStart(4)} ${((all.damage[w] ?? 0) / n).toFixed(0).padStart(4)}`,
    );
}
