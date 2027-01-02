// Scrapfall, as the hub sees it: one React component that follows the contract in packages/shared.
import { useEffect, useRef, useState } from 'react';
import { create } from '@game-hub/shared/scrapfall';
import type { BotId, Level, State } from '@game-hub/shared/scrapfall';
import type { HubGameProps } from '@game-hub/shared';
import { Battle, ComputerOpponent, ServerOpponent, type Hud, type MatchLink } from './battle.ts';
import { ICON } from './icons.ts';
import { MOCK_SEED, MockServer, mockMode } from './mock.ts';
import { TEAM, showArena } from './scene.ts';
import { click, endSound } from './sound.ts';

/** A practice battle against the computer. */
export type ScrapfallSettings = { seed: number; bots: [BotId, BotId]; level: Level; online?: undefined };

/** A match on the server. players must be in the same order as state.bots, so players[seat] is you. */
export type OnlineSettings = {
  online: { seat: number; state: State; secondsLeft: number; link: MatchLink };
};

/** The first version has one arena, as planned. */
const ARENA = 0;

function newBattle(settings: ScrapfallSettings | OnlineSettings) {
  if (settings.online) {
    const { seat, state, secondsLeft, link } = settings.online;
    return new Battle(state, new ServerOpponent(link), seat, secondsLeft);
  }
  const { bots, seed, level } = settings;
  const mock = import.meta.env.DEV ? mockMode(location.search) : null;
  const state = create(bots, mock ? MOCK_SEED : seed, ARENA);
  return new Battle(
    state,
    mock ? new ServerOpponent(new MockServer(state, level, mock === 'drift')) : new ComputerOpponent(level),
  );
}

export default function Scrapfall({
  roomId,
  players,
  settings,
  onGameEnd,
  onLeave,
}: HubGameProps<ScrapfallSettings | OnlineSettings>) {
  const stage = useRef<HTMLDivElement>(null);
  const [battle] = useState(() => newBattle(settings));
  const [hud, setHud] = useState<Hud>(() => battle.hud);

  useEffect(() => {
    battle.onChange = () => setHud(battle.hud);
    // While developing, React makes a second battle and throws it away. This one must get the results.
    battle.listen();
    // Show what changed before this point, such as a result that came at once.
    battle.onChange();
    const close = showArena(stage.current!, battle);
    return () => {
      battle.onChange = () => {};
      close();
    };
  }, [battle]);

  const { winners } = hud;
  useEffect(() => {
    if (!winners) return;
    endSound(winners.includes(battle.seat));
    onGameEnd({
      matchId: roomId,
      winnerIds: winners.map((i) => players[i]!.id),
      rounds: battle.world.s.round - 1,
    });
    // Only when the battle ends.
  }, [winners]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const move = battle.hud.moves[Number(e.key) - 1];
      const nudge = { ArrowLeft: [-0.025, 0], ArrowRight: [0.025, 0], ArrowUp: [0, 3], ArrowDown: [0, -3] }[
        e.key
      ];
      if (move) battle.choose(move.key);
      else if (nudge) {
        e.preventDefault();
        battle.nudgeAim(nudge[0]!, nudge[1]!);
      } else if (e.key === 'Enter' && !e.repeat && !(e.target instanceof HTMLButtonElement))
        void battle.lockIn();
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [battle]);

  const planning = hud.phase === 'plan';
  return (
    <div className="flex h-full flex-col bg-ink text-cream select-none">
      <header className="flex items-center gap-3 px-3 py-2">
        <button onClick={onLeave} className="min-h-11 rounded-lg px-2 font-bold text-mint">
          Leave
        </button>
        <p className="flex-1 text-center font-bold">Round {hud.round}</p>
        <p
          className={`w-12 text-right text-xl font-bold tabular-nums ${hud.seconds < 6 ? 'text-ember' : ''}`}
        >
          {planning ? hud.seconds : ''}
        </p>
      </header>

      <div className="grid grid-cols-2 gap-3 px-3 pb-2">
        {hud.bots.map((bot, i) => (
          <div key={bot.seat}>
            <p className="flex justify-between text-sm font-bold">
              <span>{i ? `${players[bot.seat]!.name} (${bot.name})` : 'You'}</span>
              <span className="tabular-nums">{bot.hp || 'Out'}</span>
            </p>
            <div className="mt-1 h-2 rounded-full bg-black/40">
              <div
                className="h-full rounded-full transition-[width]"
                style={{ width: `${(100 * bot.hp) / bot.max}%`, background: TEAM[i] }}
              />
            </div>
          </div>
        ))}
      </div>

      <div className="relative min-h-0 flex-1">
        <div
          ref={stage}
          className="absolute inset-0 touch-none overflow-hidden"
          role="img"
          aria-label="The battlefield. Drag to aim, or use the arrow keys."
        />
        {hud.strike && (
          <p className="absolute inset-x-0 top-2 mx-auto w-fit rounded-full bg-ember px-3 py-1 text-sm font-bold text-ink">
            Air strike after this turn!
          </p>
        )}
      </div>

      <p className="flex min-h-14 items-center justify-center px-4 text-center text-sm" aria-live="polite">
        {hud.message}
      </p>

      <div className="grid grid-cols-4 gap-2 px-3">
        {hud.moves.map((move) => (
          <button
            key={move.key}
            disabled={!planning || move.wait > 0}
            aria-pressed={planning && move.key === hud.weapon}
            onClick={() => {
              click();
              battle.choose(move.key);
            }}
            className="flex min-h-18 flex-col items-center justify-center gap-1 rounded-xl border-2 border-transparent bg-panel px-1 text-xs font-bold disabled:opacity-45 aria-pressed:border-gold aria-pressed:text-gold"
          >
            <svg viewBox="0 0 24 24" className="size-6 fill-current" aria-hidden="true">
              <path fillRule="evenodd" d={ICON[move.key]} />
            </svg>
            <span>{move.name}</span>
            {move.wait > 0 && <span>{move.wait === 1 ? '1 turn' : `${move.wait} turns`}</span>}
          </button>
        ))}
      </div>
      <div className="p-3 pb-[max(.75rem,env(safe-area-inset-bottom))]">
        <button
          disabled={!planning}
          onClick={() => {
            click();
            void battle.lockIn();
          }}
          className="min-h-13 w-full rounded-xl bg-ember text-lg font-bold text-ink disabled:opacity-45"
        >
          {planning ? 'Lock in' : 'Wait'}
        </button>
      </div>
    </div>
  );
}
