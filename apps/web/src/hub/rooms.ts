// The one lobby this app uses, connected to the match server.
import { createLobby, serverAddress, type TokenStore } from './lobby.ts';
import { loginToken } from './supabase.ts';

export { explain } from './lobby.ts';

const address = serverAddress(import.meta.env.VITE_COLYSEUS_URL, location);

/** False on a web address that has no match server yet. Everything except rooms still works there. */
export const hasRooms = address !== null;
export const NO_ROOMS = 'Online rooms are not open yet. You can play the computer.';

// The token is kept per tab, so two tabs are two players. When a tab closes it leaves its token
// behind in localStorage, so opening the invite link again gives back the same seat.
const TOKEN = 'hub.seat';
const tokens: TokenStore = {
  read(roomId) {
    try {
      const left = localStorage.getItem(TOKEN);
      if (left?.startsWith(`${roomId}:`)) {
        localStorage.removeItem(TOKEN);
        if (!sessionStorage.getItem(TOKEN)?.startsWith(`${roomId}:`)) sessionStorage.setItem(TOKEN, left);
      }
      const token = sessionStorage.getItem(TOKEN);
      return token?.startsWith(`${roomId}:`) ? token : null;
    } catch {
      return null; // Private browsing can block saving.
    }
  },
  write(token) {
    try {
      sessionStorage.setItem(TOKEN, token);
    } catch {
      // Then a page reload takes a new seat.
    }
  },
};
addEventListener('pagehide', () => {
  try {
    const token = sessionStorage.getItem(TOKEN);
    if (token) localStorage.setItem(TOKEN, token);
  } catch {
    // Same as above.
  }
});

export const lobby = createLobby(address ?? location.origin, tokens, undefined, loginToken);
export const createRoom = lobby.create;
export const leaveRoom = lobby.leave;

addEventListener('online', () => lobby.retry());
