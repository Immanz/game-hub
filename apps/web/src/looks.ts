// The four designs to choose from. Each one has its own pictures, lettering, buttons and explosions.
// Once the team has picked, the others can go or become extra arenas.

export type LookId = 'truck' | 'glass' | 'card' | 'ink';
type Spot = [x: number, y: number, r: number];

export type Look = {
  name: string;
  about: string;
  /** Lettering for names, numbers and big words. */
  font: string;
  /** Size of the robot picture in pixels. */
  body: [width: number, height: number];
  /** In pixels of the pictures: the window in the body, and the shoulder joint of the arm. */
  window: Spot;
  joint: Spot;
  /** Size of the platform picture in pixels. */
  beam: [width: number, height: number];
  /** In pixels of the platform picture: where feet stand, and where the beam ends. */
  walk: number;
  base: number;
  /** The part of the platform picture that breakable pieces are cut from. Null for panes of glass. */
  piece: [top: number, bottom: number] | null;
  /** A light mist over the painting during a battle, so the robots stand out. */
  haze: string;
  /** Outline and shadow color. */
  dark: string;
  /** Yours, then your rival's. */
  team: [string, string];
  /** From the surface down. */
  liquid: string[];
  wave: 'water' | 'scallop' | 'paper';
  sank: string;
  blast: { shape: 'round' | 'petal' | 'paper' | 'star'; colors: [string, string, string]; smoke: string };
  bits: string[];
};

export const LOOKS: Record<LookId, Look> = {
  truck: {
    name: 'Truck art rooftops',
    about: 'Painted tin, kites and tassels above an old city at sunset.',
    font: 'Rakkas',
    body: [420, 427],
    window: [209, 187, 66],
    joint: [54, 55, 52],
    beam: [1400, 287],
    walk: 3,
    base: 168,
    piece: [2, 42],
    haze: '#ffb877',
    dark: '#1c0f2e',
    team: ['#ffc53d', '#ff5d73'],
    liquid: ['#ffe08a', '#19a7a0', '#0d6f86', '#123f73'],
    wave: 'scallop',
    sank: 'took a dip',
    blast: { shape: 'petal', colors: ['#d81e4a', '#ff9a1f', '#fff0b8'], smoke: '#3b1d4d' },
    bits: ['#ffc53d', '#19a7a0', '#d81e4a', '#2f9e44'],
  },
  glass: {
    name: 'The drowned glasshouse',
    about: 'Brass machines in a greenhouse the jungle took back.',
    font: 'Grenze Gotisch',
    body: [420, 471],
    window: [245, 224, 50],
    joint: [64, 66, 50],
    beam: [1400, 302],
    walk: 84,
    base: 268,
    piece: null,
    haze: '#dff0c0',
    dark: '#14211a',
    team: ['#f4d27a', '#f08bb5'],
    liquid: ['#e4f5c8', '#8cc8a2', '#4c9479', '#1f5a4c'],
    wave: 'water',
    sank: 'sank',
    blast: { shape: 'round', colors: ['#b5451c', '#f0a035', '#fff3c9'], smoke: '#26352c' },
    bits: ['#a9c94a', '#5e8f34', '#b5451c', '#d9b45b'],
  },
  card: {
    name: 'Cardboard theatre',
    about: 'A handmade stage of boxes, bottle caps and tape.',
    font: 'Gochi Hand',
    body: [400, 439],
    window: [187, 216, 58],
    joint: [44, 62, 44],
    beam: [1176, 114],
    walk: 66,
    base: 110,
    piece: [66, 110],
    haze: '#dbe9f2',
    dark: '#3a2a1d',
    team: ['#e63b2e', '#4a5fe0'],
    liquid: ['#eaf6fb', '#7fc0dd', '#4f9cc4', '#3577a3'],
    wave: 'paper',
    sank: 'got soggy',
    blast: { shape: 'paper', colors: ['#e63b2e', '#f4a522', '#fff6e0'], smoke: '#f4efe6' },
    bits: ['#c89a63', '#e63b2e', '#f4a522', '#2f8f83'],
  },
  ink: {
    name: 'Shipbreakers',
    about: 'A storm-lit ship graveyard drawn in heavy ink.',
    font: 'Passion One',
    body: [393, 431],
    window: [262, 212, 56],
    joint: [33, 33, 31],
    beam: [1240, 202],
    walk: 9,
    base: 98,
    piece: [5, 32],
    haze: '#a9c0ca',
    dark: '#0a0f14',
    team: ['#ff7a1a', '#2ee6e0'],
    liquid: ['#dfe9ec', '#33566a', '#17303f', '#0a161e'],
    wave: 'water',
    sank: 'went under',
    blast: { shape: 'star', colors: ['#0a0f14', '#ff7a1a', '#fff8ea'], smoke: '#0a0f14' },
    bits: ['#0a0f14', '#ff7a1a', '#f3ead8'],
  },
};
export const LOOK_IDS = Object.keys(LOOKS) as LookId[];
export const picture = (look: LookId, file: string) => `/games/scrapfall/looks/${look}/${file}.webp`;

const isLook = (id: string | null): id is LookId => LOOK_IDS.includes(id as LookId);

function saved(): LookId {
  const asked = new URLSearchParams(location.search).get('look');
  if (isLook(asked)) return asked;
  try {
    const kept = localStorage.getItem('look');
    return isLook(kept) ? kept : 'truck';
  } catch {
    return 'truck';
  }
}

export let look: LookId = 'truck';

/** Switch the whole app to a design. styles.css does the rest. */
export function setLook(id: LookId) {
  look = id;
  document.documentElement.dataset.look = id;
  // The phone's own bar at the top takes the color of the design.
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', LOOKS[id].dark);
  document.documentElement.style.setProperty('--picture-bg', `url(${picture(id, 'bg')})`);
  document.documentElement.style.setProperty('--picture-beam', `url(${picture(id, 'platform')})`);
  document.documentElement.style.setProperty('--picture-fire', `url(${picture(id, 'fire')})`);
  try {
    localStorage.setItem('look', id);
  } catch {
    // Private browsing: the design is simply not remembered.
  }
}
setLook(saved());
