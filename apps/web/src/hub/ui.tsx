// Small pieces used on more than one screen.
import type { ComponentProps, ReactNode } from 'react';
import type { Avatar, AvatarBot, AvatarColor } from '@game-hub/shared';
import { BOTS, type BotId } from '@game-hub/shared/scrapfall';
import { botSvg } from '../games/scrapfall/bots.ts';
import { go } from './router.ts';

export const bots = Object.keys(BOTS) as BotId[];

export const AVATAR_BACKGROUND: Record<AvatarColor, string> = {
  gold: '#ffd27a',
  mint: '#a5e0c2',
  sky: '#9ccbe8',
  rose: '#f2a99b',
};

export const BotDrawing = ({ id, className }: { id: BotId; className: string }) => (
  <div className={className} dangerouslySetInnerHTML={{ __html: botSvg(id) }} />
);

export function AvatarPicture({ avatar, className = 'size-12' }: { avatar: Avatar; className?: string }) {
  const [bot, color] = avatar.split('-') as [AvatarBot, AvatarColor];
  return (
    <div
      className={`grid shrink-0 place-items-center overflow-hidden rounded-full ${className}`}
      style={{ background: AVATAR_BACKGROUND[color] }}
    >
      <BotDrawing id={bot} className="w-[85%]" />
    </div>
  );
}

export function MainButton({ className = '', ...props }: ComponentProps<'button'>) {
  return (
    <button
      {...props}
      className={`min-h-13 w-full rounded-xl bg-ember px-4 text-lg font-bold text-ink disabled:opacity-45 ${className}`}
    />
  );
}

/** A button you choose one of. */
export function Choice({ className = '', chosen, ...props }: ComponentProps<'button'> & { chosen: boolean }) {
  return (
    <button
      {...props}
      aria-pressed={chosen}
      className={`min-h-11 rounded-xl border-2 border-transparent bg-panel text-sm font-bold disabled:opacity-45 aria-pressed:border-gold aria-pressed:text-gold ${className}`}
    />
  );
}

export function BotPicker({
  bot,
  onPick,
  disabled,
}: {
  bot: BotId;
  onPick(bot: BotId): void;
  disabled?: boolean;
}) {
  return (
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
      {bots.map((id) => (
        <Choice key={id} chosen={id === bot} disabled={disabled} onClick={() => onPick(id)} className="p-2">
          <BotDrawing id={id} className="mx-auto w-16" />
          {BOTS[id].name}
        </Choice>
      ))}
    </div>
  );
}

export function Page({ title, back, children }: { title: string; back?: boolean; children: ReactNode }) {
  return (
    <main className="mx-auto max-w-2xl px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-10">
      {back && (
        <button onClick={() => go('/')} className="min-h-11 pr-4 font-bold text-mint">
          Back
        </button>
      )}
      <h1 className="text-3xl font-bold">{title}</h1>
      {children}
    </main>
  );
}
