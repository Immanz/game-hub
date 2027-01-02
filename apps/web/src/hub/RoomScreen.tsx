// The lobby: share the link, choose a bot and say you are ready.
import { useEffect, useState, useSyncExternalStore } from 'react';
import type { Profile } from '@game-hub/shared';
import { BOTS } from '@game-hub/shared/scrapfall';
import type { Seat } from './lobby.ts';
import { lastBot, rememberBot } from './profile.ts';
import { OnlineBattle, prepareBattle } from './OnlineBattle.tsx';
import { lobby } from './rooms.ts';
import { Phrases } from './Phrases.tsx';
import { AvatarPicture, BotPicker, MainButton, Page, Robot } from './ui.tsx';

export function RoomScreen({ id, profile }: { id: string; profile: Profile }) {
  const { seats, myId, wanted, reconnecting, problem, match } = useSyncExternalStore(
    lobby.subscribe,
    lobby.getView,
  );
  useEffect(prepareBattle, []);
  useEffect(() => lobby.enter(id, { ...profile, bot: lastBot() }), [id, profile]);

  const mySeat = seats.find((seat) => seat.id === myId);
  if (!mySeat || !wanted) {
    return (
      <Page title="Room" back>
        <p role="status" className="mt-4">
          {problem || 'Joining the room'}
        </p>
        {problem && (
          <MainButton className="mt-6" onClick={lobby.retry}>
            Try again
          </MainButton>
        )}
      </Page>
    );
  }

  // Show your own choice at once. On slow internet the server's answer takes a while.
  const me = { ...mySeat, ...wanted };
  const friend = seats.find((seat) => seat !== mySeat);

  if (match) {
    return (
      <OnlineBattle
        roomId={id}
        myName={profile.name}
        match={match}
        friend={friend}
        askedAgain={wanted.ready}
        reconnecting={reconnecting}
      />
    );
  }

  return (
    <Page title="Scrapfall room" back>
      <p role="status" className="mt-2 text-sm text-gold empty:hidden">
        {reconnecting ? 'Reconnecting' : friend && !friend.connected ? `${friend.name} lost connection` : ''}
      </p>
      <ul className="mt-5 grid grid-cols-2 gap-3">
        <SeatCard seat={me} you />
        {friend ? (
          <SeatCard seat={friend} rival />
        ) : (
          <li className="grid place-items-center rounded-2xl border-2 border-dashed border-mint/40 p-4 text-center text-mint">
            Waiting for your friend
          </li>
        )}
      </ul>

      {!friend && <Invite />}
      {friend && <Phrases roomId={id} myName={profile.name} />}

      <h2 className="mt-6 mb-2 font-bold">Your bot</h2>
      <BotPicker
        bot={me.bot}
        onPick={(bot) => {
          rememberBot(bot);
          lobby.pickBot(bot);
        }}
        disabled={me.ready}
      />

      <MainButton className="mt-6" onClick={() => lobby.setReady(!me.ready)}>
        {me.ready ? 'Cancel ready' : 'Ready'}
      </MainButton>
      <p role="status" className="mt-3 text-center">
        {!friend
          ? 'The battle needs two players.'
          : mySeat.ready && me.ready && friend.ready
            ? 'Starting the battle'
            : me.ready
              ? `Waiting for ${friend.name}.`
              : 'Press Ready when you have chosen a bot.'}
      </p>
    </Page>
  );
}

function SeatCard({ seat, you, rival }: { seat: Seat; you?: boolean; rival?: boolean }) {
  return (
    <li
      className={`flex flex-col items-center rounded-2xl border-2 bg-panel p-4 text-center ${seat.ready ? 'border-gold' : 'border-transparent'}`}
    >
      <Robot id={seat.bot} rival={rival} className="w-full max-w-40" />
      <div className="mt-2 flex max-w-full items-center gap-2 font-bold">
        <AvatarPicture avatar={seat.avatar} className="size-8" />
        <span className="truncate">
          {seat.name}
          {you && ' (you)'}
        </span>
      </div>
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
      <button onClick={share} className="btn-second mt-3 min-h-12 w-full text-lg">
        {'share' in navigator ? 'Share link' : 'Copy link'}
      </button>
      <p role="status" className="mt-2 text-sm empty:hidden">
        {note}
      </p>
    </section>
  );
}
