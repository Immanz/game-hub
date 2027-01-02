// An online match: the battle, then the result with a rematch.
import { Suspense, lazy, useEffect, useState } from 'react';
import type { HubPlayer, MatchResult } from '@game-hub/shared';
import type { LobbyView, Seat } from './lobby.ts';
import { ResultCard } from './ResultCard.tsx';
import { Phrases } from './Phrases.tsx';
import { lobby } from './rooms.ts';
import { go } from './router.ts';

// Phaser is large, so it is only downloaded when a battle starts.
const loadGame = () => import('../games/scrapfall/index.tsx');
const Scrapfall = lazy(loadGame);

/** Download the game while the players are still in the lobby, so nobody loses time to choose. */
export const prepareBattle = () => void loadGame().catch(() => {});

type Props = {
  roomId: string;
  myName: string;
  match: NonNullable<LobbyView['match']>;
  friend: Seat | undefined;
  askedAgain: boolean;
  reconnecting: boolean;
};

export function OnlineBattle({ roomId, myName, match, friend, askedAgain, reconnecting }: Props) {
  const { battle, over, names } = match;
  const { seat, state } = battle;
  const rival = names[1 - seat]!;
  const players: HubPlayer[] = battle.players.map((id, i) => ({
    id,
    name: names[i]!,
    kind: i === seat ? 'me' : 'online',
  }));

  // The result waits until the last turn has been shown, except when there is no last turn to show.
  const [watched, setWatched] = useState('');
  const showResult = over && (over.left || watched === battle.key);
  const result: MatchResult | null = showResult
    ? { matchId: over.matchId, rounds: over.rounds, winnerIds: over.winners.map((i) => players[i]!.id) }
    : null;

  // A phone that slept through the end starts the screen again with a battle that is already over.
  useEffect(() => {
    if (state.winners) setWatched(battle.key);
  }, [battle.key]);

  const note = !friend
    ? `${rival} left.`
    : !friend.connected
      ? `${friend.name} lost connection.`
      : askedAgain
        ? `Waiting for ${friend.name}.`
        : friend.ready
          ? `${friend.name} wants to play again!`
          : '';

  return (
    <main className="relative mx-auto h-dvh max-w-5xl">
      <Suspense fallback={<p className="grid h-full place-items-center font-bold">Loading the arena</p>}>
        <Scrapfall
          key={battle.key}
          roomId={battle.matchId}
          players={players}
          settings={{ online: battle }}
          onGameEnd={() => setWatched(battle.key)}
          onLeave={() => go('/')}
        />
      </Suspense>
      {!result && (
        <p
          role="status"
          className="pointer-events-none absolute inset-x-0 top-26 z-3 mx-auto w-fit rounded-full bg-panel px-4 py-1 text-sm font-bold text-gold empty:hidden"
        >
          {reconnecting ? 'Reconnecting' : friend && !friend.connected ? `${rival} lost connection` : ''}
        </p>
      )}
      {result && (
        <ResultCard
          result={result}
          myId={players[seat]!.id}
          bots={[state.bots[seat]!.id, state.bots[1 - seat]!.id]}
          onRematch={friend && (() => lobby.setReady(true))}
          onLeave={() => {
            lobby.setReady(false);
            lobby.closeMatch();
          }}
          leaveLabel={friend ? 'Change bot' : 'Back to the room'}
          waiting={askedAgain}
          note={note}
        >
          {friend && <Phrases roomId={roomId} myName={myName} />}
        </ResultCard>
      )}
    </main>
  );
}
