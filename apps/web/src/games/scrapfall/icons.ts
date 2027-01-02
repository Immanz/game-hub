// Small one-color icons for weapons and crates, on a 24 x 24 grid.
import type { CrateKind, WeaponKey } from '@game-hub/shared/scrapfall';

export const ICON: Record<WeaponKey | CrateKind, string> = {
  jump: 'M12 2l7 8h-4v5H9v-5H5ZM5 18h14v3H5Z',
  missile: 'M21 3c-6 0-10 2-13 6l-4 1 3 2-1 3 3 3 3-1 2 3 1-4c4-3 6-7 6-13ZM4 17l3 3-5 2Z',
  pounce: 'M4 3c6 4 8 9 7 18C6 16 4 10 4 3ZM10 2c6 4 8 9 7 18-5-5-7-11-7-18ZM16 3c4 3 6 7 5 14-4-4-5-9-5-14Z',
  fan: 'M2 12 20 2l-7 9ZM2 12h21l-9 3ZM2 12l17 10-11-5Z',
  dome: 'M2 19a10 12 0 0 1 20 0h-4a6 8 0 0 0-12 0Z',
  mortar: 'M11 8a7 7 0 1 1 0 14 7 7 0 0 1 0-14ZM13 7l2-4 6-1-1 3-3 0-1 3Z',
  orb: 'M13 1 4 13h6l-2 10 12-14h-7Z',
  repulse: 'M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8ZM12 0l4 5H8ZM12 24l-4-5h8ZM0 12l5-4v8ZM24 12l-5 4V8Z',
  cluster:
    'M12 1a4 4 0 1 1 0 8 4 4 0 0 1 0-8ZM5 9a4 4 0 1 1 0 8 4 4 0 0 1 0-8ZM19 9a4 4 0 1 1 0 8 4 4 0 0 1 0-8ZM12 15a4 4 0 1 1 0 8 4 4 0 0 1 0-8Z',
  fireball: 'M12 1c1 6 7 8 7 14a7 7 0 0 1-14 0c0-3 2-5 3-7 1 2 2 3 3 3 1-3-1-6 1-10Z',
  blink: 'M3 3h8v3H6v5H3ZM21 21h-8v-3h5v-5h3ZM12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8Z',
  ghosts: 'M12 2a8 8 0 0 1 8 8v12l-4-3-4 3-4-3-4 3V10a8 8 0 0 1 8-8ZM8 8v4h3V8ZM13 8v4h3V8Z',
  rail: 'M1 10h22v4H1ZM5 5h3v14H5ZM12 5h3v14h-3Z',
  burst: 'M1 4h10l4 2-4 2H1ZM8 10h10l4 2-4 2H8ZM1 16h10l4 2-4 2H1Z',
  repair: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6Z',
  recharge: 'M13 1 4 13h6l-2 10 12-14h-7Z',
  power: 'M12 2l9 10h-5v9H8v-9H3Z',
  armor: 'M12 1l9 4v7c0 6-4 9-9 11-5-2-9-5-9-11V5Z',
};
