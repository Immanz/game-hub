import { useState } from 'react';
import type { Profile } from '@game-hub/shared';
import { LOOKS, look, picture } from '../looks.ts';
import { lastBot } from './profile.ts';
import { NO_ROOMS, createRoom, explain, hasRooms } from './rooms.ts';
import { go } from './router.ts';
import { AvatarPicture, MainButton, Robot } from './ui.tsx';

export function HomeScreen({ profile }: { profile: Profile }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  // How high the robots stand, as a part of the 10 by 7 stage.
  const { beam, walk } = LOOKS[look],
    floor = `${(((beam[1] - walk) / beam[0]) * 1000) / 7 - 1}%`;

  const invite = async () => {
    if (!hasRooms) return setProblem(NO_ROOMS);
    setBusy(true);
    setProblem('');
    try {
      const id = await createRoom({ ...profile, bot: lastBot() });
      // On slow internet the player may have opened another screen by now. Do not pull them back.
      if (id) go(`/room/${id}`);
    } catch (error) {
      setProblem(explain(error));
      setBusy(false);
    }
  };

  return (
    <main className="home">
      <header className="flex items-start justify-between gap-4">
        <h1 className="home-name">Scrapfall</h1>
        <div className="flex shrink-0 gap-2">
          <button onClick={() => go('/designs')} className="home-pitch min-h-12">
            Designs
          </button>
          <button
            onClick={() => go('/profile')}
            className="home-pitch flex min-h-12 min-w-0 shrink-0 items-center gap-2"
            aria-label={`${profile.name}, edit your profile`}
          >
            <span className="max-w-32 truncate">{profile.name}</span>
            <AvatarPicture avatar={profile.avatar} className="size-10" />
          </button>
        </div>
      </header>

      <div className="home-stage">
        <section className="w-full max-w-sm justify-self-center space-y-3 landscape:justify-self-start">
          <p className="home-pitch">Pick a move in secret. Both bots fire at once.</p>
          <MainButton onClick={invite} disabled={busy}>
            {busy ? 'Making a room' : 'Invite a friend'}
          </MainButton>
          <button onClick={() => go('/scrapfall')} className="btn-second min-h-13 w-full px-4 text-xl">
            Play the computer
          </button>
          <p role="status" className="home-pitch empty:hidden">
            {problem}
          </p>
        </section>
        <div className="home-bots" aria-hidden="true">
          <Robot id={lastBot()} style={{ position: 'absolute', left: '4%', bottom: floor, width: '44%' }} />
          <Robot
            id={lastBot() === 'cinder' ? 'volt' : 'cinder'}
            rival
            style={{
              position: 'absolute',
              right: '4%',
              bottom: floor,
              width: '36%',
              transform: 'scaleX(-1)',
            }}
          />
          <img src={picture(look, 'platform')} alt="" style={{ left: 0, bottom: 0, width: '100%' }} />
        </div>
      </div>
    </main>
  );
}
