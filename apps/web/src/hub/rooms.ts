// The one lobby this app uses, connected to the match server.
import { createLobby, type TokenStore } from './lobby.ts';

export { explain } from './lobby.ts';

// With no address set, use the computer that served this page. That also works for phones on the same Wi-Fi.
const address = import.meta.env.VITE_COLYSEUS_URL || `${location.protocol}//${location.hostname}:2567`;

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

export const lobby = createLobby(address, tokens);
export const createRoom = lobby.create;
export const leaveRoom = lobby.leave;

addEventListener('online', () => lobby.retry());
