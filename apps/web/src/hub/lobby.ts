// Your seat in a room, and keeping it when the internet is slow or drops.
// No React and no browser page in here, so the tests can run it against the real match server.
import { Client, type Room } from '@colyseus/sdk';
import type { ClientMessages, JoinOptions, LobbyPlayer, MatchOver, ServerMessages } from '@game-hub/shared';
import type { BotId } from '@game-hub/shared/scrapfall';
import { createMatch, type BattleStart, type Match } from './match.ts';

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
  /** The online match, until its result screen is closed. `names` are in the order of the bots. */
  match: { battle: BattleStart; over: MatchOver | null; names: string[] } | null;
};

/** Where the reconnection token is kept, so that a page reload does not lose the seat. */
export type TokenStore = { read(roomId: string): string | null; write(token: string): void };

type Visit = {
  id: string;
  me: JoinOptions;
  room: Room | null;
  wanted: Wanted | null;
  match: Match | null;
  /** The seat the match belongs to. */
  matchSeat: string;
  /** Everyone who was here, so that a name stays known after its player left. */
  names: Map<string, string>;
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
const NOTHING: LobbyView = {
  seats: [],
  myId: '',
  wanted: null,
  reconnecting: false,
  problem: '',
  match: null,
};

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

/**
 * Where the match server is. With no setting, use the computer that served this page, which also works for
 * phones on the same Wi-Fi. A real web address (https) has no match server next to it, so that gives null.
 */
export const serverAddress = (setting: string | undefined, page: { protocol: string; hostname: string }) =>
  setting?.trim() || (page.protocol === 'https:' ? null : `http://${page.hostname}:2567`);

function inTime<T>(work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('No answer in time')), JOIN_MS);
  });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}

/** `login` gives proof of the guest login, or null. It may take long or fail: playing does not wait for it. */
export function createLobby(
  address: string,
  tokens: TokenStore,
  pingMs = 2500,
  login?: () => Promise<string | null>,
) {
  const server = new Client(address, {
    fetchFn: (url, options) => fetch(url, { ...options, signal: AbortSignal.timeout(ANSWER_MS) }),
  });
  const listeners = new Set<() => void>();
  let asking: { id: string; attempt: Promise<Room> } | null = null;
  let view = NOTHING;
  // Only one room at a time. It lives outside React, so drawing a screen twice never takes two seats.
  let current: Visit | null = null;

  const show = (change: Partial<LobbyView>) => {
    view = { ...view, ...change };
    listeners.forEach((listener) => listener());
  };

  const visit = (id: string, me: JoinOptions): Visit => {
    leave();
    current = {
      id,
      me,
      room: null,
      wanted: null,
      match: null,
      matchSeat: '',
      names: new Map(),
      failedAt: 0,
      tryNow() {},
    };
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

  /**
   * Pressing Back and opening the same room again can happen before the server has answered. Two questions
   * would get the same seat, and giving one back would take away the other. So use the answer that is coming.
   */
  function askForSeat(mine: Visit): Promise<Room> {
    if (asking?.id === mine.id) return asking.attempt;
    const attempt = takeSeat(mine);
    const mySearch = (asking = { id: mine.id, attempt });
    const done = () => {
      if (asking === mySearch) asking = null;
    };
    attempt.then((room) => {
      done();
      sitDown(current?.id === mine.id ? current : mine, room);
    }, done);
    return attempt;
  }

  async function join(mine: Visit) {
    mine.tryNow = () => {};
    for (let wait = 500; current === mine && !mine.room; wait = Math.min(wait * 2, 4000)) {
      const attempt = askForSeat(mine);
      try {
        await inTime(attempt);
      } catch (error) {
        if (asking?.attempt === attempt) asking = null;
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
    mine.match = null;
    show({ ...NOTHING, problem });
  }

  function sitDown(mine: Visit, room: Room) {
    // We left, or another try was faster.
    if (current !== mine || mine.room) return void room.leave();
    mine.room = room;
    tokens.write(room.reconnectionToken);
    // Colyseus can reconnect by itself, but it keeps asking for a seat that the server already gave away.
    // "join" below asks for the same seat first, and takes a new one when that is refused.
    room.reconnection.enabled = false;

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

    proveLogin(mine, room);
    listenToMatch(mine, room);

    let behind = true;
    room.onStateChange((state: { players?: Map<string, LobbyPlayer & { connected?: boolean }> }) => {
      const me = state.players?.get(room.sessionId);
      if (current !== mine || !me) return;
      for (const [id, player] of state.players!) mine.names.set(id, player.name);
      // We were away so long that the seat was given away, and the match with it.
      if (mine.match && mine.matchSeat !== room.sessionId) endMatch(mine);
      // Being ready was for playing against the one who left.
      const friendLeft = view.seats.some((p) => p.id !== view.myId && !state.players!.has(p.id));
      if (friendLeft && mine.wanted) mine.wanted = { ...mine.wanted, ready: false };
      if (behind) catchUp(mine, me);
      behind = false;
      const seats = [...state.players!].map(([id, p]) => ({
        id,
        name: p.name,
        avatar: p.avatar,
        bot: p.bot,
        ready: p.ready,
        // The match server can hold the seat of someone who dropped. Until it does, nobody is "away".
        connected: p.connected !== false,
      }));
      show({ seats, myId: room.sessionId, wanted: mine.wanted, reconnecting: false, problem: '' });
    });
    room.onLeave((code) => {
      clearInterval(heartbeat);
      if (current !== mine) return;
      mine.room = null;
      // Joining again by itself would make two tabs push each other out forever.
      if (code === TAKEN_OVER) return stop(mine, 'The room closed here. Is it open in another tab?');
      // Keep the lobby on screen and sit down again.
      mine.failedAt = Date.now();
      show({ reconnecting: true });
      void join(mine);
    });
  }

  /** Sent again for every match, in case the check failed before. The server asks only once. */
  function proveLogin(mine: Visit, room: Room) {
    login?.().then(
      (token) => {
        if (token && mine.room === room) send('login', { token });
      },
      () => {},
    );
  }

  function listenToMatch(mine: Visit, room: Room) {
    const on = <Type extends keyof ServerMessages>(
      type: Type,
      react: (message: ServerMessages[Type]) => void,
    ) =>
      room.onMessage(type as string, (message: ServerMessages[Type]) => {
        if (current === mine && mine.room === room) react(message);
      });

    on('matchStart', (start) => {
      if (mine.match?.id === start.matchId) return mine.match.resume(start);
      proveLogin(mine, room);
      mine.match = createMatch(
        start,
        (move) => send('lockIn', move),
        () => showMatch(mine),
      );
      mine.matchSeat = room.sessionId;
      // Being ready was for this match. The next one has to be asked for again.
      if (mine.wanted) mine.wanted = { ...mine.wanted, ready: false };
      showMatch(mine);
    });
    on('turnResult', (turn) => mine.match && !mine.match.over && mine.match.result(turn));
    on('matchOver', (over) => {
      if (mine.match?.id !== over.matchId || mine.match.over) return;
      mine.match.over = over;
      showMatch(mine);
    });
  }

  function showMatch(mine: Visit) {
    const { match } = mine;
    show({
      wanted: mine.wanted,
      match: match && {
        battle: match.battle,
        over: match.over,
        names: match.battle.players.map((id) => mine.names.get(id) ?? 'Player'),
      },
    });
  }

  function endMatch(mine: Visit) {
    mine.match = null;
    showMatch(mine);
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

    /** Make a room, sit down in it, and get its id for the invite link. Null if you left while waiting. */
    async create(me: JoinOptions): Promise<string | null> {
      const mine = visit('', me);
      const ask = () => server.create('scrapfall', me);
      // One lost connection is normal on bad internet, so try once more before saying that it failed.
      const attempt = ask().catch((error) => {
        if (isRefused(error) || current !== mine) throw error;
        return ask();
      });
      attempt.then(
        (room) => {
          mine.id = room.roomId;
          sitDown(mine, room);
        },
        () => {},
      );
      try {
        const { roomId } = await inTime(attempt);
        return current === mine ? roomId : null;
      } catch (error) {
        if (current !== mine) return null;
        current = null;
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
    /** Close the result screen and go back to the lobby. */
    closeMatch() {
      if (current?.match?.over) endMatch(current);
    },
    setReady(ready: boolean) {
      want({ ready });
      send('ready', { ready });
    },
  };
}
