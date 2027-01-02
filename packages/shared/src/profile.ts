// A player's nickname and picture. The hub edits these, and the match server checks them again.

export const AVATAR_BOTS = ['scythe', 'bastion', 'volt', 'cinder', 'wraith', 'longshot'] as const;
export const AVATAR_COLORS = ['gold', 'mint', 'sky', 'rose'] as const;
export type AvatarBot = (typeof AVATAR_BOTS)[number];
export type AvatarColor = (typeof AVATAR_COLORS)[number];
/** A ready-made picture, for example "volt-gold". Nobody can upload their own. */
export type Avatar = `${AvatarBot}-${AvatarColor}`;
export type Profile = { name: string; avatar: Avatar };

export const MAX_NAME = 16;

/** Make any text safe to use as a nickname. */
export function cleanName(name: unknown): string {
  const text = typeof name === 'string' ? name : '';
  const clean = text
    .replace(/[\p{C}<>]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
  return [...clean].slice(0, MAX_NAME).join('').trim() || 'Player';
}

/** Turn anything into a picture we really have. */
export function cleanAvatar(avatar: unknown): Avatar {
  const [bot, color, ...rest] = typeof avatar === 'string' ? avatar.split('-') : [];
  const known =
    rest.length === 0 && AVATAR_BOTS.some((b) => b === bot) && AVATAR_COLORS.some((c) => c === color);
  return known ? (avatar as Avatar) : 'scythe-gold';
}
