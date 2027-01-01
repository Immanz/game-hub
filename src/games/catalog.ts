import type { ImageSourcePropType } from 'react-native';
import lockstep from './bundles/lockstep';
import scrapfall from './bundles/scrapfall';

export type Game = { id: string; name: string; blurb: string; color: string; ink: string; screen: string; art: ImageSourcePropType; html: string };

// To add a game: make a folder in games/, run "npm run games", then add it here.
export const games: Game[] = [
  { id: 'scrapfall', name: 'Scrapfall', blurb: 'Aim, fire together, and be the last bot standing.', color: '#ff8f4a', ink: '#0b262c', screen: '#0b262c', art: require('../../assets/games/scrapfall.png'), html: scrapfall },
  { id: 'lockstep', name: 'Lockstep', blurb: 'Pick a move in secret. Outguess your rival.', color: '#a33a3f', ink: '#fff3e6', screen: '#22090e', art: require('../../assets/games/lockstep.png'), html: lockstep },
];
export const comingUp = ['Bhabhi Thulla', 'a color-matching card game'];
