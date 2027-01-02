import type { MatchResult } from '@game-hub/shared';
import { MainButton } from './ui.tsx';

/** Shown over the game when a match ends. */
export function ResultCard({
  result,
  myId,
  onRematch,
  onLeave,
}: {
  result: MatchResult;
  myId: string;
  onRematch(): void;
  onLeave(): void;
}) {
  const won = result.winnerIds.includes(myId);
  return (
    <div className="absolute inset-0 grid place-items-center bg-ink/70 p-6">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="result"
        className="w-full max-w-sm rounded-2xl bg-panel p-6 text-center"
      >
        <h2 id="result" className="text-3xl font-bold">
          {!won ? 'You lost' : result.winnerIds.length > 1 ? 'Shared win' : 'You win'}
        </h2>
        <p className="mt-2">
          {result.rounds} {result.rounds === 1 ? 'round' : 'rounds'}
        </p>
        <MainButton autoFocus onClick={onRematch} className="mt-6">
          Play again
        </MainButton>
        <button onClick={onLeave} className="mt-2 min-h-11 w-full rounded-xl font-bold text-mint">
          Change bot
        </button>
      </section>
    </div>
  );
}
