// Your seat in a room, and keeping it when the internet is slow or drops.
// No React and no browser page in here, so the tests can run it against the real match server.
import { Client, type Room } from '@colyseus/sdk';
import type { ClientMessages, JoinOptions, LobbyPlayer } from '@game-hub/shared';
import type { BotId } from '@game-hub/shared/scrapfall';

export type Seat = LobbyPlayer & { id: string };
type Wanted = { bot: BotId; ready: boolean };

/** Everything the room screen shows. */
export type LobbyView = {
  /** Empty until you have a seat. */
  seats: Seat[];
  myId: string;
  /** What you chose last. The server may not know it yet. */
  wanted: Wanted | null;
  reconnecting: boolean;
  problem: string;
};

/** Where the reconnection token is kept, so that a page reload does not lose the seat. */
export type TokenStore = { read(roomId: string): string | null; write(token: string): void };

type Visit = {
  id: string;
  me: JoinOptions;
  room: Room | null;
  wanted: Wanted | null;
  /** When the connection last failed. */
  failedAt: number;
  /** Skip the wait before the next try, or start again after we stopped trying. */
  tryNow(): void;
};

// Close codes from https://docs.colyseus.io/room.md
const TAKEN_OVER = 4002,
  MAY_TRY_RECONNECT = 4010;
const ANSWER_MS = 12_000,
  JOIN_MS = 30_000,
  MISSED_PINGS = 4;
const NOTHING: LobbyView = { seats: [], myId: '', wanted: null, reconnecting: false, problem: '' };

const isRefused = (error: unknown) => {
  // The server answers with a code from 520 to 529 when a room cannot be joined.
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === 'number' && code >= 520 && code < 530;
};

/** What went wrong, in words a player understands. */
export const explain = (error: unknown) =>
  isRefused(error)
    ? 'This room is full or has already closed.'
    : 'The match server is not answering. Check your internet and try again.';

function inTime<T>(work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('No answer in time')), JOIN_MS);
  });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}

export function createLobby(address: string, tokens: TokenStore, pingMs = 2500) {
  const server = new Client(address, {
    fetchFn: (url, options) => fetch(url, { ...options, signal: AbortSignal.timeout(ANSWER_MS) }),
  });
  const listeners = new Set<() => void>();
  let view = NOTHING;
  // Only one room at a time. It lives outside React, so drawing a screen twice never takes two seats.
  let current: Visit | null = null;

  const show = (change: Partial<LobbyView>) => {
    view = { ...view, ...change };
    listeners.forEach((listener) => listener());
  };

  const visit = (id: string, me: JoinOptions): Visit => {
    leave();
    current = { id, me, room: null, wanted: null, failedAt: 0, tryNow() {} };
    return current;
  };

  /** Take the same seat back if we had one, or else a new one. */
  async function takeSeat({ id, me, wanted }: Visit): Promise<Room> {
    const token = tokens.read(id);
    if (token) {
      try {
        return await server.reconnect(token);
      } catch (error) {
        if (!isRefused(error)) throw error;
      }
    }
    return server.joinById(id, { ...me, bot: wanted?.bot ?? me.bot });
  }

  async function join(mine: Visit) {
    mine.tryNow = () => {};
    for (let wait = 500; current === mine && !mine.room; wait = Math.min(wait * 2, 4000)) {
      const attempt = takeSeat(mine);
      attempt.then(
        (room) => sitDown(mine, room),
        () => {},
      );
      try {
        await inTime(attempt);
      } catch (error) {
        if (current !== mine || mine.room) return;
        // After a failed try, the seat that looks taken may be our own. The server frees it within 15 seconds.
        const maybeOurs = Date.now() - mine.failedAt < 20_000;
        if (isRefused(error) && !maybeOurs) return stop(mine, explain(error));
        if (!isRefused(error)) {
          mine.failedAt = Date.now();
          show({ problem: explain(error) });
        }
        await new Promise<void>((done) => {
          mine.tryNow = done;
          setTimeout(done, wait);
        });
      }
    }
  }

  function stop(mine: Visit, problem: string) {
    mine.tryNow = () => {
      show({ problem: '' });
      void join(mine);
    };
    show({ ...NOTHING, problem });
  }

  function sitDown(mine: Visit, room: Room) {
    // We left, or another try was faster.
    if (current !== mine || mine.room) return void room.leave();
    mine.room = room;
    tokens.write(room.reconnectionToken);
    // Colyseus retries by itself. Keep trying for longer than the server holds the seat. Do not keep
    // old messages: "catchUp" sends the newest choice instead.
    Object.assign(room.reconnection, {
      minUptime: 0,
      maxDelay: 2000,
      maxRetries: 40,
      maxEnqueuedMessages: 0,
    });

    // A dead connection can look open for minutes, so ask the server for a sign of life.
    let missed = 0;
    const heartbeat = setInterval(() => {
      if (missed >= MISSED_PINGS) {
        missed = 0;
        room.connection.close(MAY_TRY_RECONNECT);
      } else {
        missed++;
        room.ping(() => (missed = 0));
      }
    }, pingMs);

    let behind = true;
    room.onStateChange((state: { players?: Map<string, LobbyPlayer> }) => {
      const me = state.players?.get(room.sessionId);
      if (current !== mine || !me || room.reconnection.isReconnecting) return;
      if (behind) catchUp(mine, me);
      behind = false;
      const seats = [...state.players!].map(([id, p]) => ({
        id,
        name: p.name,
        avatar: p.avatar,
        bot: p.bot,
        ready: p.ready,
        connected: p.connected,
      }));
      show({ seats, myId: room.sessionId, wanted: mine.wanted, reconnecting: false, problem: '' });
    });
    room.onDrop(() => {
      missed = 0;
      behind = true;
      if (current === mine) show({ reconnecting: true });
    });
    room.onLeave((code) => {
      clearInterval(heartbeat);
      if (current !== mine) return;
      mine.room = null;
      // Joining again by itself would make two tabs push each other out forever.
      if (code === TAKEN_OVER) return stop(mine, 'The room closed here. Is it open in another tab?');
      // The seat is gone, but the room may still be there. Keep the lobby on screen and sit down again.
      mine.failedAt = Date.now();
      show({ reconnecting: true });
      void join(mine);
    });
  }

  /** Tell the server about choices it missed. */
  function catchUp(mine: Visit, seat: LobbyPlayer) {
    const want = (mine.wanted ??= { bot: seat.bot, ready: seat.ready });
    const newBot = want.bot !== seat.bot;
    if (newBot) {
      if (seat.ready) send('ready', { ready: false });
      send('pickBot', { bot: want.bot });
    }
    if (want.ready !== seat.ready || (newBot && want.ready)) send('ready', { ready: want.ready });
  }

  function send<Type extends keyof ClientMessages>(type: Type, message: ClientMessages[Type]) {
    current?.room?.send(type, message);
  }

  function want(change: Partial<Wanted>) {
    if (!current?.wanted) return;
    current.wanted = { ...current.wanted, ...change };
    show({ wanted: current.wanted });
  }

  function leave() {
    const room = current?.room;
    current = null;
    room?.leave().catch(() => {});
    show(NOTHING);
  }

  return {
    getView: () => view,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },

    /** Make a room, sit down in it, and get its id for the invite link. */
    async create(me: JoinOptions): Promise<string> {
      const mine = visit('', me);
      const attempt = server.create('scrapfall', me);
      attempt.then(
        (room) => {
          mine.id = room.roomId;
          sitDown(mine, room);
        },
        () => {},
      );
      try {
        return (await inTime(attempt)).roomId;
      } catch (error) {
        if (current === mine) current = null;
        throw error;
      }
    },

    enter(id: string, me: JoinOptions) {
      if (current?.id !== id) void join(visit(id, me));
    },

    /** Try again without waiting, for example when the internet is back. */
    retry() {
      if (!current?.room) current?.tryNow();
    },

    leave,

    pickBot(bot: BotId) {
      want({ bot });
      send('pickBot', { bot });
    },
    setReady(ready: boolean) {
      want({ ready });
      send('ready', { ready });
    },
  };
}
