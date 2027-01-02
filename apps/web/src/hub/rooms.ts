// Creating, joining and leaving rooms on the match server.
import { Client, type Room } from '@colyseus/sdk';
import type { ClientMessages, JoinOptions } from '@game-hub/shared';

// With no address set, use the computer that served this page. That also works for phones on the same Wi-Fi.
const address = import.meta.env.VITE_COLYSEUS_URL || `${location.protocol}//${location.hostname}:2567`;
const server = new Client(address);

// Only one room at a time. It lives outside React, so drawing a screen twice never takes two seats.
let current: { id: string; room: Promise<Room> } | null = null;

export async function createRoom(me: JoinOptions): Promise<string> {
  leaveRoom();
  const room = await server.create('scrapfall', me);
  current = { id: room.roomId, room: Promise.resolve(room) };
  return room.roomId;
}

export function enterRoom(id: string, me: JoinOptions): Promise<Room> {
  if (current?.id === id) return current.room;
  leaveRoom();
  const room: Promise<Room> = server.joinById(id, me);
  const mine = { id, room };
  current = mine;
  room.then(
    (joined) =>
      joined.onLeave(() => {
        if (current === mine) current = null;
      }),
    () => {
      if (current === mine) current = null;
    },
  );
  return room;
}

export function leaveRoom() {
  current?.room.then((room) => room.leave()).catch(() => {});
  current = null;
}

export function send<Type extends keyof ClientMessages>(
  room: Room,
  type: Type,
  message: ClientMessages[Type],
) {
  room.send(type, message);
}

/** What went wrong, in words a player understands. */
export function explain(error: unknown): string {
  const code = (error as { code?: unknown } | null)?.code;
  // The server answers with a code from 520 to 529 when a room cannot be joined.
  if (typeof code === 'number' && code >= 520 && code < 530)
    return 'This room is full or has already closed.';
  return 'The match server is not answering. Check your internet and try again.';
}
