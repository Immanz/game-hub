// Scrapfall, as the hub sees it: one React component that follows the contract in packages/shared.
import { useEffect, useRef, useState } from 'react';
import { create } from '@game-hub/shared/scrapfall';
import type { ArenaId, BotId, Level } from '@game-hub/shared/scrapfall';
import type { HubGameProps } from '@game-hub/shared';
import { Battle, ComputerOpponent, type Hud } from './battle.ts';
import { ICON } from './icons.ts';
import { showArena } from './scene.ts';
import { click, endSound } from './sound.ts';

/** Without an arena, the seed picks one. */
export type ScrapfallSettings = { seed: number; bots: [BotId, BotId]; level: Level; arena?: ArenaId };

export default function Scrapfall({
  roomId,
  players,
  settings,
  onGameEnd,
  onLeave,
}: HubGameProps<ScrapfallSettings>) {
  const stage = useRef<HTMLDivElement>(null);
  const [battle] = useState(
    () =>
      new Battle(create(settings.bots, settings.seed, settings.arena), new ComputerOpponent(settings.level)),
  );
  const [hud, setHud] = useState<Hud>(() => battle.hud);

  useEffect(() => {
    battle.onChange = () => setHud(battle.hud);
    const close = showArena(
      stage.current!,
      battle,
      players.map((player) => player.name),
    );
    return () => {
      battle.onChange = () => {};
      close();
    };
  }, [battle]);

  const { winners } = hud;
  useEffect(() => {
    if (!winners) return;
    endSound(winners.includes(0));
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
    <div className="battle" data-open={planning}>
      <div
        ref={stage}
        className="absolute inset-0 touch-none overflow-hidden"
        role="img"
        aria-label={`The battlefield. Drag to aim, or use the arrow keys. ${hud.bots
          .map((bot, i) => `${players[i]!.name}: ${bot.hp} of ${bot.max} health`)
          .join('. ')}`}
      />

      <button onClick={onLeave} className="hud-back" aria-label="Leave the battle">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M15 4 7 12l8 8" fill="none" stroke="currentColor" strokeWidth="4" />
        </svg>
      </button>
      <p className="hud-clock" data-late={hud.seconds < 6} aria-label={`${hud.seconds} seconds left`}>
        <span>{hud.seconds}</span>
      </p>
      <p className="hud-round">Round {hud.round}</p>
      {hud.strike && <p className="hud-strike">Air strike after this turn!</p>}
      <p className="hud-note" aria-live="polite">
        {hud.message}
      </p>

      <div className="hud-panel">
        {hud.moves.map((move) => (
          <button
            key={move.key}
            disabled={!planning || move.wait > 0}
            aria-pressed={move.key === hud.weapon}
            aria-label={move.wait ? `${move.name}, ready in ${move.wait}` : move.name}
            title={move.name}
            onClick={() => {
              click();
              battle.choose(move.key);
            }}
            className="hud-slot"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path fillRule="evenodd" d={ICON[move.key]} />
            </svg>
            {move.wait > 0 && <b>{move.wait}</b>}
          </button>
        ))}
        <button
          disabled={!planning}
          onClick={() => {
            click();
            void battle.lockIn();
          }}
          className="hud-fire"
        >
          Fire
        </button>
      </div>

      <p className="turn-phone">Turn your phone sideways</p>
    </div>
  );
}
