import test, { beforeEach } from 'node:test';
import A from 'node:assert/strict';
import { lastBot, loadProfile, rememberBot, saveProfile } from '../src/hub/profile.ts';

const kept = new Map<string, string>();
const storage = (change = {}) =>
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => void kept.set(key, value),
      ...change,
    },
  });
beforeEach(() => {
  kept.clear();
  storage();
});

test('a profile and a bot are remembered', () => {
  A.equal(loadProfile(), null);
  saveProfile({ name: 'Ana', avatar: 'volt-mint' });
  A.deepEqual(loadProfile(), { name: 'Ana', avatar: 'volt-mint' });
  rememberBot('wraith');
  A.equal(lastBot(), 'wraith');
});

test('broken saved data is repaired or ignored', () => {
  kept.set('hub.profile', '{not json');
  A.equal(loadProfile(), null);
  kept.set('hub.profile', '{"name":"<b>","avatar":"dragon-gold"}');
  A.deepEqual(loadProfile(), { name: 'b', avatar: 'scythe-gold' });
  kept.set('hub.bot', 'toString');
  A.equal(lastBot(), 'scythe');
});

test('the app still works when the browser blocks saving', () => {
  const blocked = () => {
    throw new Error('blocked');
  };
  storage({ getItem: blocked, setItem: blocked });
  saveProfile({ name: 'Ana', avatar: 'volt-mint' });
  A.equal(loadProfile(), null);
  A.equal(lastBot(), 'scythe');
});
