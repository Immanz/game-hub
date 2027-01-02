import { useState } from 'react';
import type { Profile } from '@game-hub/shared';
import { lastBot } from './profile.ts';
import { createRoom, explain } from './rooms.ts';
import { go } from './router.ts';
import { AvatarPicture, MainButton } from './ui.tsx';

export function HomeScreen({ profile }: { profile: Profile }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  const invite = async () => {
    setBusy(true);
    setProblem('');
    try {
      go(`/room/${await createRoom({ ...profile, bot: lastBot() })}`);
    } catch (error) {
      setProblem(explain(error));
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto max-w-2xl px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-10">
      <header className="flex items-center justify-between gap-4">
        <h1 className="text-3xl font-bold">Game Hub</h1>
        <button
          onClick={() => go('/profile')}
          className="flex min-h-12 min-w-0 items-center gap-2 font-bold"
          aria-label={`${profile.name}, edit your profile`}
        >
          <span className="truncate">{profile.name}</span>
          <AvatarPicture avatar={profile.avatar} />
        </button>
      </header>

      <article className="mt-6 overflow-hidden rounded-2xl bg-panel">
        <img src="/games/scrapfall.svg" alt="" className="aspect-[2/1] w-full object-cover" />
        <div className="p-4">
          <h2 className="text-xl font-bold">Scrapfall</h2>
          <p className="mt-1 text-mint">Pick a move in secret. Both bots fire at once.</p>
          <MainButton onClick={invite} disabled={busy} className="mt-4">
            {busy ? 'Making a room' : 'Invite a friend'}
          </MainButton>
          <button
            onClick={() => go('/scrapfall')}
            className="mt-2 min-h-12 w-full rounded-xl border-2 border-mint/50 font-bold text-mint"
          >
            Play the computer
          </button>
          <p role="status" className="mt-2 text-gold empty:hidden">
            {problem}
          </p>
        </div>
      </article>
    </main>
  );
}
