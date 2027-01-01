// Quick phrases in a room: tap one to send it, and see the last few that arrived.
import { useEffect, useRef, useState } from 'react';
import { EMOTES, PHRASES, SEND_GAP, phraseText, type PhraseId } from '@game-hub/shared';
import { joinPhrases } from './phrases.ts';
import { hasSupabase } from './supabase.ts';

const SHOWN = 3;
const SHOW_FOR = 5000;

/** `from` is a player id, or null for your own phrases. */
type Line = { key: number; from: string | null; phrase: PhraseId };

export function Phrases(props: { roomId: string; myName: string }) {
  // The key starts fresh when the room changes.
  return hasSupabase ? <PhraseBar key={props.roomId} {...props} /> : null;
}

function PhraseBar({ roomId, myName }: { roomId: string; myName: string }) {
  const [lines, setLines] = useState<Line[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [ready, setReady] = useState(false);
  const [resting, setResting] = useState(false);
  const connection = useRef<ReturnType<typeof joinPhrases> | null>(null);
  const nextKey = useRef(0);
  const timers = useRef(new Set<number>());

  const later = (run: () => void, ms: number) => {
    const timer = window.setTimeout(() => {
      timers.current.delete(timer);
      run();
    }, ms);
    timers.current.add(timer);
  };

  const show = (from: string | null, phrase: PhraseId) => {
    const key = nextKey.current++;
    setLines((now) => [...now, { key, from, phrase }].slice(-SHOWN));
    later(() => setLines((now) => now.filter((line) => line.key !== key)), SHOW_FOR);
  };

  useEffect(() => {
    const waiting = timers.current;
    const joined = joinPhrases(roomId, {
      onPhrase: show,
      onName: (from, name) => setNames((now) => ({ ...now, [from]: name })),
      onReady: setReady,
    });
    connection.current = joined;
    return () => {
      joined.leave();
      waiting.forEach((timer) => clearTimeout(timer));
      waiting.clear();
    };
  }, [roomId]);

  const say = (phrase: PhraseId) => {
    if (!connection.current?.send(phrase)) return;
    show(null, phrase);
    setResting(true);
    later(() => setResting(false), SEND_GAP);
  };

  // Buttons stay focusable while they rest, so keyboard players do not lose their place.
  const button = (phrase: PhraseId, label?: string) => (
    <button
      key={phrase}
      type="button"
      aria-label={label}
      aria-disabled={!ready || resting}
      onClick={() => say(phrase)}
      className="min-h-11 min-w-11 shrink-0 rounded-xl bg-panel px-3 text-sm font-bold aria-disabled:opacity-45"
    >
      {phraseText(phrase)}
    </button>
  );

  return (
    <section aria-label="Quick phrases" className="mt-6">
      <ul aria-live="polite" className="min-h-18 text-sm">
        {lines.map(({ key, from, phrase }) => (
          <li key={key} className="leading-6">
            <b className="text-mint">{from === null ? myName : (names[from] ?? 'Player')}</b>{' '}
            {phraseText(phrase)}
          </li>
        ))}
      </ul>
      <div className="mt-2 flex gap-2 overflow-x-auto pb-1">{PHRASES.map(({ id }) => button(id))}</div>
      <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
        {EMOTES.map(({ id, name }) => button(id, name))}
      </div>
      {!ready && <p className="mt-1 text-sm text-mint">Connecting phrases</p>}
    </section>
  );
}
