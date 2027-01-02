// The quick phrases and emotes players can send each other. There is no typed chat.
// Only the short id travels over the internet, and ids we do not know are thrown away.

export const PHRASES = [
  { id: 'hi', text: 'Hey, good to see you!' },
  { id: 'luck', text: 'Good luck out there!' },
  { id: 'rdy', text: 'Ready when you are.' },
  { id: 'wait', text: 'One sec, nearly there.' },
  { id: 'nice', text: 'Okay, that was smooth.' },
  { id: 'wow', text: 'Did you see that?!' },
  { id: 'oops', text: 'That was not the plan.' },
  { id: 'plan', text: 'All part of my master plan.' },
  { id: 'warm', text: 'I was only warming up!' },
  { id: 'snack', text: 'Winner picks the snacks.' },
  { id: 'again', text: 'One more round?' },
  { id: 'gg', text: 'Great game, that was fun!' },
] as const;

/** `name` is what a screen reader says. */
export const EMOTES = [
  { id: 'e-wave', text: '👋', name: 'Wave' },
  { id: 'e-lol', text: '😂', name: 'Laugh' },
  { id: 'e-cool', text: '😎', name: 'Cool' },
  { id: 'e-gasp', text: '😮', name: 'Surprised' },
  { id: 'e-think', text: '🤔', name: 'Thinking' },
  { id: 'e-sweat', text: '😅', name: 'Phew' },
  { id: 'e-clap', text: '👏', name: 'Clap' },
  { id: 'e-fire', text: '🔥', name: 'On fire' },
] as const;

export type PhraseId = (typeof PHRASES)[number]['id'] | (typeof EMOTES)[number]['id'];

const TEXTS = new Map<unknown, string>([...PHRASES, ...EMOTES].map(({ id, text }) => [id, text]));

export const isPhraseId = (id: unknown): id is PhraseId => TEXTS.has(id);
export const phraseText = (id: PhraseId): string => TEXTS.get(id)!;

/** What travels: the phrase id, the sender's player id, and the time on the sender's phone. */
export type PhraseMessage = { p: PhraseId; s: string; t: number };

const PLAYER_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** Check a message from the internet. Anything odd gives null, and extra fields are left behind. */
export function readPhrase(message: unknown): PhraseMessage | null {
  if (typeof message !== 'object' || message === null) return null;
  const { p, s, t } = message as Record<string, unknown>;
  if (!isPhraseId(p) || typeof s !== 'string' || !PLAYER_ID.test(s)) return null;
  return typeof t === 'number' && Number.isFinite(t) ? { p, s, t } : null;
}

/** At most one phrase per second from each player. */
export const PHRASE_GAP = 1000;
/** Senders wait a little longer, so an uneven connection does not push two phrases under the limit. */
export const SEND_GAP = 1200;
/** A phrase that arrives this much later than usual is old news. */
export const MAX_LATE = 4000;
/** More senders than this at once is not a real room. */
export const MAX_SENDERS = 16;
const FORGET_AFTER = 30_000;

/**
 * Decides which received phrases to show. `now` is the time on this phone, in milliseconds.
 *
 * Phone clocks are often wrong, so "sent at" cannot be compared with our own clock directly. Instead we
 * remember the smallest difference seen for each sender, and measure lateness from there. The first phrase
 * from a sender has nothing to compare with, so it is always shown.
 */
export function createPhraseFilter() {
  const senders = new Map<string, { shown: number; difference: number }>();
  return (message: PhraseMessage, now: number): boolean => {
    // Forgetting quiet senders also repairs things when somebody's clock was changed.
    for (const [id, sender] of senders) if (now - sender.shown > FORGET_AFTER) senders.delete(id);

    const difference = now - message.t;
    const sender = senders.get(message.s);
    if (!sender) {
      if (senders.size >= MAX_SENDERS) return false;
      senders.set(message.s, { shown: now, difference });
      return true;
    }
    const late = difference - sender.difference > MAX_LATE;
    sender.difference = Math.min(sender.difference, difference);
    if (late || now - sender.shown < PHRASE_GAP) return false;
    sender.shown = now;
    return true;
  };
}
