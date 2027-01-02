// The guest profile. It is kept on this phone, and copied to Supabase once that is set up.
import {
  AVATAR_BOTS,
  AVATAR_COLORS,
  cleanAvatar,
  cleanName,
  type Avatar,
  type Profile,
} from '@game-hub/shared';
import { BOTS, type BotId } from '@game-hub/shared/scrapfall';

const PROFILE = 'hub.profile',
  BOT = 'hub.bot';

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Private browsing can block saving. The app still works until it is closed.
  }
}

export function loadProfile(): Profile | null {
  try {
    const saved = JSON.parse(read(PROFILE) ?? 'null') as Partial<Profile> | null;
    return saved ? { name: cleanName(saved.name), avatar: cleanAvatar(saved.avatar) } : null;
  } catch {
    return null;
  }
}

export const saveProfile = (profile: Profile) => write(PROFILE, JSON.stringify(profile));

const any = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)]!;
export const randomAvatar = (): Avatar => `${any(AVATAR_BOTS)}-${any(AVATAR_COLORS)}`;

/** The bot this player used last. */
export function lastBot(): BotId {
  const bot = read(BOT);
  return bot && Object.hasOwn(BOTS, bot) ? (bot as BotId) : 'scythe';
}
export const rememberBot = (bot: BotId) => write(BOT, bot);
