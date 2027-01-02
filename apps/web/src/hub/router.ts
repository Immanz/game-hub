// Which screen to show, from the web address. Invite links look like /room/abc123.
import { useSyncExternalStore } from 'react';

export type Route =
  | { screen: 'home' }
  | { screen: 'designs' }
  | { screen: 'practice' }
  | { screen: 'profile' }
  | { screen: 'room'; id: string };

export function readRoute(path: string): Route {
  const [first, second] = path.split('/').filter(Boolean);
  if (first === 'scrapfall') return { screen: 'practice' };
  if (first === 'designs') return { screen: 'designs' };
  if (first === 'profile') return { screen: 'profile' };
  if (first === 'room' && second && /^[\w-]{1,40}$/.test(second)) return { screen: 'room', id: second };
  return { screen: 'home' };
}

const MOVED = 'hub:moved';

export function go(path: string) {
  history.pushState(null, '', path);
  dispatchEvent(new Event(MOVED));
  scrollTo(0, 0);
}

function listen(onMove: () => void) {
  addEventListener('popstate', onMove);
  addEventListener(MOVED, onMove);
  return () => {
    removeEventListener('popstate', onMove);
    removeEventListener(MOVED, onMove);
  };
}

export const usePath = () => useSyncExternalStore(listen, () => location.pathname);
