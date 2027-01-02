import test from 'node:test';
import A from 'node:assert/strict';
import {
  EMOTES,
  MAX_LATE,
  MAX_SENDERS,
  PHRASES,
  PHRASE_GAP,
  SEND_GAP,
  createPhraseFilter,
  isPhraseId,
  phraseText,
  readPhrase,
} from '../src/hub/phrase-list.ts';

const player = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ann = player(1),
  ben = player(2);

test('every phrase has its own short id and some text', () => {
  const all = [...PHRASES, ...EMOTES];
  A.equal(PHRASES.length, 12);
  A.equal(EMOTES.length, 8);
  A.equal(new Set(all.map((p) => p.id)).size, all.length);
  for (const { id, text } of all) {
    A.ok(id.length <= 8, id);
    A.equal(phraseText(id), text);
  }
});

test('unknown ids are not phrases', () => {
  A.ok(isPhraseId('gg'));
  A.ok(isPhraseId('e-wave'));
  for (const bad of ['', 'GG', 'typed text', 'constructor', '__proto__', null, undefined, 1, {}, ['gg']])
    A.equal(isPhraseId(bad), false);
});

test('messages are checked, and anything extra is left behind', () => {
  A.deepEqual(readPhrase({ p: 'gg', s: ann, t: 5, text: 'typed text' }), { p: 'gg', s: ann, t: 5 });
  for (const bad of [
    null,
    'gg',
    {},
    { p: 'typed text', s: ann, t: 5 },
    { p: 'gg', s: 'typed text', t: 5 },
    { p: 'gg', s: `${ann} typed text`, t: 5 },
    { p: 'gg', s: ann },
    { p: 'gg', s: ann, t: '5' },
    { p: 'gg', s: ann, t: NaN },
  ])
    A.equal(readPhrase(bad), null);
});

test('each sender gets one phrase per second', () => {
  const show = createPhraseFilter();
  const from = (s: string, now: number) => show({ p: 'gg', s, t: now }, now);
  A.ok(SEND_GAP >= PHRASE_GAP);
  A.equal(from(ann, 0), true);
  A.equal(from(ann, PHRASE_GAP - 1), false);
  A.equal(from(ben, PHRASE_GAP - 1), true, 'one player does not block another');
  A.equal(from(ann, PHRASE_GAP), true, 'a dropped phrase does not restart the wait');
});

test('old phrases are dropped, even when the sender has a wrong clock', () => {
  for (const wrong of [0, -3_600_000, 3_600_000]) {
    const show = createPhraseFilter();
    const sent = (at: number, arrives: number) => show({ p: 'gg', s: ann, t: at + wrong }, arrives);
    A.equal(sent(0, 100), true);
    A.equal(sent(2000, 2000 + MAX_LATE), true, 'a bit slow is fine');
    A.equal(sent(8000, 8101 + MAX_LATE), false, 'stuck on the way');
    A.equal(sent(14_000, 14_100), true, 'back to normal');
  }
});

test('a changed clock does not silence a player for good', () => {
  const show = createPhraseFilter();
  A.equal(show({ p: 'gg', s: ann, t: 100_000 }, 0), true);
  A.equal(show({ p: 'gg', s: ann, t: 50_000 }, 5000), false);
  A.equal(show({ p: 'gg', s: ann, t: 80_000 }, 35_000), true);
});

test('made-up senders cannot flood the screen', () => {
  const show = createPhraseFilter();
  let shown = 0;
  for (let i = 0; i < 100; i++) if (show({ p: 'gg', s: player(i), t: 0 }, 0)) shown++;
  A.equal(shown, MAX_SENDERS);
});
