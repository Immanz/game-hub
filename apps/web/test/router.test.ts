import test from 'node:test';
import A from 'node:assert/strict';
import { readRoute } from '../src/hub/router.ts';

test('web addresses open the right screen', () => {
  A.deepEqual(readRoute('/'), { screen: 'home' });
  A.deepEqual(readRoute('/scrapfall'), { screen: 'practice' });
  A.deepEqual(readRoute('/designs'), { screen: 'designs' });
  A.deepEqual(readRoute('/room/aB3_x-9/'), { screen: 'room', id: 'aB3_x-9' });
  for (const bad of ['/room', '/room/', '/room/<script>', `/room/${'a'.repeat(99)}`, '/nothing'])
    A.deepEqual(readRoute(bad), { screen: 'home' });
});
