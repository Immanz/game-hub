// Scrapfall against the computer: choose a bot, play, see the result.
import { Suspense, lazy, useState } from 'react';
import type { HubPlayer, MatchResult, Profile } from '@game-hub/shared';
import {
  ARENAS,
  ARENA_IDS,
  BOTS,
  WEAPONS,
  type ArenaId,
  type BotId,
  type Level,
} from '@game-hub/shared/scrapfall';
import type { ScrapfallSettings } from '../games/scrapfall/index.tsx';
import { lastBot, rememberBot } from './profile.ts';
import { ResultCard } from './ResultCard.tsx';
import { BotPicker, Choice, MainButton, Page, Robot, bots } from './ui.tsx';

// Phaser is large, so it is only downloaded when a battle starts.
const Scrapfall = lazy(() => import('../games/scrapfall/index.tsx'));

type Match = { roomId: string; players: HubPlayer[]; settings: ScrapfallSettings };
const levels: [Level, string][] = [
  ['rookie', 'Easy'],
  ['pro', 'Normal'],
  ['champion', 'Hard'],
];

function newMatch(profile: Profile, bot: BotId, level: Level, arena: ArenaId): Match {
  const others = bots.filter((id) => id !== bot);
  const rival = others[Math.floor(Math.random() * others.length)]!;
  return {
    roomId: `practice-${Date.now()}`,
    players: [
      { id: 'me', name: profile.name, kind: 'me' },
      { id: 'computer', name: 'Computer', kind: 'computer' },
    ],
    settings: { seed: Math.floor(Math.random() * 1e9), bots: [bot, rival], level, arena },
  };
}

export function PracticeScreen({ profile }: { profile: Profile }) {
  const [bot, setBot] = useState(lastBot);
  const [level, setLevel] = useState<Level>('rookie');
  const [arena, setArena] = useState<ArenaId>('foundry');
  const [match, setMatch] = useState<Match | null>(null);
  const [result, setResult] = useState<MatchResult | null>(null);
  const info = BOTS[bot];

  const play = () => {
    setResult(null);
    setMatch(newMatch(profile, bot, level, arena));
  };
  const leave = () => {
    setResult(null);
    setMatch(null);
  };

  if (match) {
    return (
      <main className="relative h-dvh">
        <Suspense fallback={<p className="grid h-full place-items-center font-bold">Loading the arena</p>}>
          <Scrapfall key={match.roomId} {...match} onGameEnd={setResult} onLeave={leave} />
        </Suspense>
        {result && (
          <ResultCard result={result} myId="me" bots={match.settings.bots} onRematch={play} onLeave={leave} />
        )}
      </main>
    );
  }

  return (
    <Page title="Play the computer" back>
      <section className="mt-4 items-center gap-5 rounded-2xl bg-panel p-5 sm:flex">
        <Robot id={bot} className="mx-auto w-36 shrink-0" />
        <div>
          <h2 className="text-2xl font-bold text-gold">{info.name}</h2>
          <p>{info.role}</p>
          <p className="mt-2 font-bold">{info.hp} health</p>
          <ul className="mt-2 space-y-1 text-sm">
            {info.sp.map((key) => (
              <li key={key}>
                <b>{WEAPONS[key].name}:</b> {WEAPONS[key].text}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <h2 className="mt-6 mb-2 font-bold">Your bot</h2>
      <BotPicker
        bot={bot}
        onPick={(id) => {
          setBot(id);
          rememberBot(id);
        }}
      />

      <h2 className="mt-6 mb-2 font-bold">Arena</h2>
      <div className="grid grid-cols-3 gap-2">
        {ARENA_IDS.map((id) => (
          <Choice key={id} chosen={id === arena} onClick={() => setArena(id)} className="px-1">
            {ARENAS[id].name}
          </Choice>
        ))}
      </div>

      <h2 className="mt-6 mb-2 font-bold">Computer level</h2>
      <div className="grid grid-cols-3 gap-2">
        {levels.map(([id, name]) => (
          <Choice key={id} chosen={id === level} onClick={() => setLevel(id)}>
            {name}
          </Choice>
        ))}
      </div>
      <MainButton className="mt-6" onClick={play}>
        Start
      </MainButton>
    </Page>
  );
}
