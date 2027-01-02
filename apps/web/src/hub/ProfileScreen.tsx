import { useState, type FormEvent } from 'react';
import {
  AVATAR_BOTS,
  AVATAR_COLORS,
  MAX_NAME,
  cleanName,
  type AvatarBot,
  type AvatarColor,
  type Profile,
} from '@game-hub/shared';
import { BOTS } from '@game-hub/shared/scrapfall';
import { randomAvatar } from './profile.ts';
import { AVATAR_BACKGROUND, AvatarPicture, BotDrawing, Choice, MainButton, Page } from './ui.tsx';

/** Choose a nickname and a picture. New players see this first. */
export function ProfileScreen({
  profile,
  onSave,
}: {
  profile: Profile | null;
  onSave(profile: Profile): void;
}) {
  const [name, setName] = useState(profile?.name ?? '');
  const [avatar, setAvatar] = useState(() => profile?.avatar ?? randomAvatar());
  const [bot, color] = avatar.split('-') as [AvatarBot, AvatarColor];
  const save = (event: FormEvent) => {
    event.preventDefault();
    onSave({ name: cleanName(name), avatar });
  };

  return (
    <Page title={profile ? 'Your profile' : 'Who is playing?'} back={profile !== null}>
      <form onSubmit={save} className="mt-6">
        <div className="flex items-center gap-4">
          <AvatarPicture avatar={avatar} className="size-24" />
          <label className="flex-1 font-bold">
            Nickname
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={MAX_NAME}
              required
              autoComplete="off"
              className="mt-1 block min-h-12 w-full rounded-xl bg-panel px-4 text-lg font-normal"
            />
          </label>
        </div>
        <p className="mt-3 text-sm text-mint">Other players see this. Do not use your full real name.</p>

        <h2 className="mt-6 mb-2 font-bold">Picture</h2>
        <div className="grid grid-cols-6 gap-2">
          {AVATAR_BOTS.map((id) => (
            <Choice
              key={id}
              type="button"
              chosen={id === bot}
              aria-label={BOTS[id].name}
              onClick={() => setAvatar(`${id}-${color}`)}
              className="p-1"
            >
              <BotDrawing id={id} className="mx-auto w-full max-w-16" />
            </Choice>
          ))}
        </div>
        <div className="mt-2 grid grid-cols-4 gap-2">
          {AVATAR_COLORS.map((id) => (
            <Choice
              key={id}
              type="button"
              chosen={id === color}
              aria-label={`${id} background`}
              onClick={() => setAvatar(`${bot}-${id}`)}
              className="p-2"
            >
              <span className="block h-6 rounded-md" style={{ background: AVATAR_BACKGROUND[id] }} />
            </Choice>
          ))}
        </div>
        <MainButton className="mt-8">{profile ? 'Save' : 'Continue'}</MainButton>
      </form>
    </Page>
  );
}
