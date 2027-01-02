import test from 'node:test';
import A from 'node:assert/strict';
import { cleanAvatar, cleanName } from '../src/index.ts';

test('nicknames are trimmed, shortened and never empty', () => {
  A.equal(cleanName('  Sam   the  Great '), 'Sam the Great');
  A.equal(cleanName('<b>Sam</b>\u0000'), 'bSam/b');
  A.equal(cleanName('a'.repeat(50)).length, 16);
  for (const bad of ['', '   ', null, 42, {}]) A.equal(cleanName(bad), 'Player');
});

test('only ready-made pictures are allowed', () => {
  A.equal(cleanAvatar('volt-mint'), 'volt-mint');
  for (const bad of ['', 'volt', 'volt-mint-x', 'volt-black', 'http://x.test/a.png', null, {}])
    A.equal(cleanAvatar(bad), 'scythe-gold');
});
