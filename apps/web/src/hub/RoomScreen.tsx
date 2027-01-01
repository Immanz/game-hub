// The lobby: share the link, choose a bot and say you are ready.
import { useEffect, useState } from 'react';
import type { Room } from '@colyseus/sdk';
import type { LobbyPlayer, Profile } from '@game-hub/shared';
import { BOTS, type BotId } from '@game-hub/shared/scrapfall';
import { lastBot, rememberBot } from './profile.ts';
import { enterRoom, explain, send } from './rooms.ts';
import { AvatarPicture, BotPicker, MainButton, Page } from './ui.tsx';

type Seat = LobbyPlayer & { id: string };
type Lobby = { players: Map<string, LobbyPlayer> };

const readSeats = (state: Lobby): Seat[] =>
  [...(state.players?.entries() ?? [])].map(([id, p]) => ({
    id,
    name: p.name,
    avatar: p.avatar,
    bot: p.bot,
    ready: p.ready,
  }));

export function RoomScreen({ id, profile }: { id: string; profile: Profile }) {
  const [room, setRoom] = useState<Room | null>(null);
  const [seats, setSeats] = useState<Seat[]>([]);
  const [problem, setProblem] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let joined: Room | null = null,
      here = true;
    const onState = (state: Lobby) => setSeats(readSeats(state));
    let again = 0;
    // Phones cut the connection when you switch apps. Take a seat again when that happens.
    const onLeave = () => {
      setRoom(null);
      again = window.setTimeout(() => setAttempt((n) => n + 1), 500);
    };
    setProblem('');
    enterRoom(id, { ...profile, bot: lastBot() }).then(
      (found) => {
        if (!here) return;
        joined = found;
        onState(found.state);
        found.onStateChange(onState);
        found.onLeave(onLeave);
        setRoom(found);
      },
      (error) => here && setProblem(explain(error)),
    );
    return () => {
      here = false;
      clearTimeout(again);
      joined?.onStateChange.remove(onState);
      joined?.onLeave.remove(onLeave);
    };
  }, [id, profile, attempt]);

  if (problem) {
    return (
      <Page title="Room" back>
        <p role="alert" className="mt-4">
          {problem}
        </p>
        <MainButton className="mt-6" onClick={() => setAttempt((n) => n + 1)}>
          Try again
        </MainButton>
      </Page>
    );
  }

  const me = seats.find((seat) => seat.id === room?.sessionId);
  if (!room || !me) {
    return (
      <Page title="Room" back>
        <p className="mt-4">Joining the room</p>
      </Page>
    );
  }

  const friend = seats.find((seat) => seat !== me);
  const pick = (bot: BotId) => {
    rememberBot(bot);
    send(room, 'pickBot', { bot });
  };

  return (
    <Page title="Scrapfall room" back>
      <ul className="mt-5 grid grid-cols-2 gap-3">
        <SeatCard seat={me} you />
        {friend ? (
          <SeatCard seat={friend} />
        ) : (
          <li className="grid place-items-center rounded-2xl border-2 border-dashed border-mint/40 p-4 text-center text-mint">
            Waiting for your friend
          </li>
        )}
      </ul>

      {!friend && <Invite />}

      <h2 className="mt-6 mb-2 font-bold">Your bot</h2>
      <BotPicker bot={me.bot} onPick={pick} disabled={me.ready} />

      <MainButton className="mt-6" onClick={() => send(room, 'ready', { ready: !me.ready })}>
        {me.ready ? 'Cancel ready' : 'Ready'}
      </MainButton>
      <p role="status" className="mt-3 text-center">
        {!friend
          ? 'The battle needs two players.'
          : me.ready && friend.ready
            ? 'You are both ready! Online battles are still being built.'
            : me.ready
              ? `Waiting for ${friend.name}.`
              : 'Press Ready when you have chosen a bot.'}
      </p>
    </Page>
  );
}

function SeatCard({ seat, you }: { seat: Seat; you?: boolean }) {
  return (
    <li
      className={`flex flex-col items-center rounded-2xl border-2 bg-panel p-4 text-center ${seat.ready ? 'border-gold' : 'border-transparent'}`}
    >
      <AvatarPicture avatar={seat.avatar} className="size-16" />
      <p className="mt-2 max-w-full truncate font-bold">
        {seat.name}
        {you && ' (you)'}
      </p>
      <p className="text-sm text-mint">{BOTS[seat.bot].name}</p>
      <p className={`mt-1 text-sm font-bold ${seat.ready ? 'text-gold' : ''}`}>
        {seat.ready ? 'Ready' : 'Choosing'}
      </p>
    </li>
  );
}

function Invite() {
  const [note, setNote] = useState('');
  const link = location.href;
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: 'Play Scrapfall with me', url: link });
      else {
        await navigator.clipboard.writeText(link);
        setNote('Copied. Send it to your friend.');
      }
    } catch (error) {
      // Closing the share window is not a problem.
      if ((error as Error).name !== 'AbortError') setNote('Press and hold the link to copy it.');
    }
  };
  return (
    <section className="mt-4 rounded-2xl bg-panel p-4">
      <h2 className="font-bold">Invite link</h2>
      <p className="mt-1 text-sm break-all text-mint select-all">{link}</p>
      <button
        onClick={share}
        className="mt-3 min-h-11 w-full rounded-xl border-2 border-mint/50 font-bold text-mint"
      >
        {'share' in navigator ? 'Share link' : 'Copy link'}
      </button>
      <p role="status" className="mt-2 text-sm empty:hidden">
        {note}
      </p>
    </section>
  );
}
