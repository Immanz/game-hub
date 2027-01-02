// Checks that the bots are fair by playing many automatic battles.
// Run: npm run balance -- [battles] [level] [players], for example: npm run balance -- 600 pro 2
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { BOTS, create, load, pick, turn } from '../packages/shared/src/scrapfall/rules.ts';
import type { BotId, Level } from '../packages/shared/src/scrapfall/rules.ts';

type Totals = {
  battles: number;
  rounds: number;
  seconds: number;
  shared: number;
  bots: Record<string, [won: number, played: number]>;
};
type Job = { from: number; to: number; level: Level; players: number };

const ids = Object.keys(BOTS) as BotId[];
const empty = (): Totals => ({
  battles: 0,
  rounds: 0,
  seconds: 0,
  shared: 0,
  bots: Object.fromEntries(ids.map((id) => [id, [0, 0]])),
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

function play({ from, to, level, players }: Job): Totals {
  const total = empty();
  for (let k = from; k < to; k++) {
    const rnd = random(k * 7919 + 3);
    const team = ids
      .map((id) => ({ id, order: rnd() }))
      .sort((a, b) => a.order - b.order)
      .slice(0, players)
      .map((x) => x.id);
    const world = load(create(team, k + 1, k % 3));
    while (!world.s.winners) {
      const t = turn(
        world,
        world.s.bots.map((b, i) => (b.alive ? pick(world, i, level, rnd) : null)),
      );
      while (!t.done) t.step();
      total.seconds += t.t;
      if (world.s.round > 80) throw new Error(`Battle ${k} never ends`);
    }
    const winners = world.s.winners;
    total.battles++;
    total.rounds += world.s.round - 1;
    if (winners.length > 1) total.shared++;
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
    players = Number(process.argv[4]) || 2;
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
          };
          new Worker(new URL(import.meta.url), { workerData: job })
            .on('message', resolve)
            .on('error', reject);
        }),
    ),
  );
  const all = parts.reduce((sum, part) => {
    sum.battles += part.battles;
    sum.rounds += part.rounds;
    sum.seconds += part.seconds;
    sum.shared += part.shared;
    for (const id of ids) {
      sum.bots[id]![0] += part.bots[id]![0];
      sum.bots[id]![1] += part.bots[id]![1];
    }
    return sum;
  }, empty());
  console.log(
    `${all.battles} battles, ${players} players, ${level}: ${(all.rounds / all.battles).toFixed(1)} rounds each, ${(all.seconds / all.rounds).toFixed(1)} seconds a turn, ${all.shared} shared wins`,
  );
  console.log(`A fair bot wins ${(100 / players).toFixed(0)}%:`);
  for (const id of ids) {
    const [won, played] = all.bots[id]!;
    console.log(`  ${BOTS[id].name.padEnd(9)} ${((100 * won) / played).toFixed(0)}%`);
  }
}
