// Sends and receives quick phrases in a room, over Supabase Realtime.
// Phrases are extras: when the internet is bad they are dropped, never saved up and never in the way.
import type { RealtimeChannel } from '@supabase/supabase-js';
import { cleanName } from '@game-hub/shared';
import {
  MAX_SENDERS,
  SEND_GAP,
  createPhraseFilter,
  readPhrase,
  type PhraseId,
  type PhraseMessage,
} from './phrase-list.ts';
import { getGuest } from './supabase.ts';

type Listener = {
  /** Somebody else sent a phrase. `from` is their player id. */
  onPhrase(from: string, phrase: PhraseId): void;
  /** The name that belongs to a player id. It can arrive a little after the phrase. */
  onName(from: string, name: string): void;
  /** True when phrases can be sent, false while the connection is away. */
  onReady(ready: boolean): void;
};

const EVENT = 'p';
const FIRST_RETRY = 1000;
const SLOWEST_RETRY = 30_000;
const NAME_TRIES = 3;

// Supabase cannot join a room again while it is still leaving it, so joining waits for this.
let leaving: Promise<unknown> = Promise.resolve();

/** Join the phrases of a room. Call `leave` when the screen closes. */
export function joinPhrases(roomId: string, listener: Listener) {
  const filter = createPhraseFilter();
  const asked = new Map<string, number>();
  let here = true;
  let me: Awaited<ReturnType<typeof getGuest>> = null;
  let channel: RealtimeChannel | null = null;
  let retry = 0;
  let wait = FIRST_RETRY;
  let lastSent = -Infinity;

  async function findName(id: string) {
    // A new player's profile may not be saved yet, so ask again with their next phrase. The limits stop
    // made-up players from causing many questions.
    const tries = asked.get(id) ?? 0;
    if (!me || tries >= NAME_TRIES || (!tries && asked.size >= MAX_SENDERS)) return;
    asked.set(id, NAME_TRIES); // Not twice at the same time.
    const { data, error } = await me.db.from('profiles').select('name').eq('id', id).maybeSingle();
    if (error || !data) asked.set(id, tries + 1);
    else if (here) listener.onName(id, cleanName(data.name));
  }

  function receive(payload: unknown) {
    const message = readPhrase(payload);
    if (!here || !message || message.s === me?.id || !filter(message, Date.now())) return;
    listener.onPhrase(message.s, message.p);
    void findName(message.s);
  }

  function startAgain() {
    clearTimeout(retry);
    if (!here) return;
    retry = window.setTimeout(start, wait);
    wait = Math.min(wait * 2, SLOWEST_RETRY);
  }

  async function start() {
    try {
      await leaving;
      me = await getGuest();
      if (!me || !here) return;
      await me.db.realtime.setAuth(); // A private channel needs to know who we are before we join.
      if (!here) return;
      const mine = me.db.channel(`room:${roomId}`, { config: { private: true } });
      channel = mine;
      mine
        .on('broadcast', { event: EVENT }, ({ payload }) => receive(payload))
        .subscribe((status) => {
          if (!here || channel !== mine) return;
          listener.onReady(status === 'SUBSCRIBED');
          if (status === 'SUBSCRIBED') wait = FIRST_RETRY;
          // After an error or a lost connection, Supabase joins again by itself. After a close it does not.
          if (status === 'CLOSED') {
            channel = null;
            startAgain();
          }
        });
    } catch {
      startAgain(); // Usually no internet yet.
    }
  }
  void start();

  return {
    /** Send a phrase. Gives false when it was not sent: too fast, or not connected. */
    send(phrase: PhraseId): boolean {
      const now = performance.now();
      if (!me || !channel || now - lastSent < SEND_GAP) return false;
      // Without this check Supabase would send it in a slower way, and it would arrive too late.
      if (channel.state !== 'joined' || !me.db.realtime.isConnected()) return false;
      lastSent = now;
      const payload: PhraseMessage = { p: phrase, s: me.id, t: Date.now() };
      void channel.send({ type: 'broadcast', event: EVENT, payload });
      return true;
    },
    leave() {
      here = false;
      clearTimeout(retry);
      if (me && channel) leaving = me.db.removeChannel(channel).catch(() => {});
      channel = null;
    },
  };
}
