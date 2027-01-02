import type { ReactNode } from 'react';
import type { MatchResult } from '@game-hub/shared';
import type { BotId } from '@game-hub/shared/scrapfall';
import { look, picture } from '../looks.ts';
import { MainButton, Robot } from './ui.tsx';

/** Shown over the game when a match ends. bots: yours first, then your rival's. */
export function ResultCard({
  result,
  myId,
  bots,
  onRematch,
  onLeave,
  leaveLabel = 'Change bot',
  waiting,
  note,
  children,
}: {
  result: MatchResult;
  myId: string;
  bots: [BotId, BotId];
  /** Missing when there is nobody left to play again with. */
  onRematch?: () => void;
  onLeave(): void;
  leaveLabel?: string;
  /** Online: you asked for a rematch, and the other player has not answered yet. */
  waiting?: boolean;
  /** Online: what the other player is doing. */
  note?: string;
  /** More to do on this screen, such as quick phrases. */
  children?: ReactNode;
}) {
  const won = result.winnerIds.includes(myId),
    shared = result.winnerIds.length > 1;
  return (
    <section role="dialog" aria-modal="true" aria-labelledby="result" className="result">
      <div className="result-stage" aria-hidden="true">
        <Robot id={bots[won ? 0 : 1]} rival={!won} className="result-winner" />
        <img src={picture(look, 'platform')} alt="" />
      </div>
      <div className="w-full max-w-xs space-y-3">
        <h2 id="result" className="home-name">
          {!won ? 'You lost' : shared ? 'Shared win' : 'You win!'}
        </h2>
        <p className="home-pitch">
          {result.rounds} {result.rounds === 1 ? 'round' : 'rounds'}
        </p>
        <p role="status" className="home-pitch empty:hidden">
          {note}
        </p>
        {onRematch && (
          <MainButton autoFocus onClick={onRematch} aria-disabled={waiting}>
            {waiting ? 'Waiting' : 'Play again'}
          </MainButton>
        )}
        <button onClick={onLeave} className="btn-second min-h-13 w-full px-4 text-xl">
          {leaveLabel}
        </button>
        {children}
      </div>
    </section>
  );
}
