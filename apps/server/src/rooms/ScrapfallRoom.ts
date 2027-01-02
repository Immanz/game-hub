import { Room, type Client, type Delayed } from 'colyseus';
import { MAX_PLAYERS, cleanAvatar, cleanName, type JoinOptions } from '@game-hub/shared';
import { BOTS, type BotId } from '@game-hub/shared/scrapfall';
import { Player, ScrapfallState } from './state.ts';

// Week 1: two players can sit down together and say they are ready.
// Week 2 adds the match: collect both secret moves, then play the turn with the shared rules.
export class ScrapfallRoom extends Room<{ state: ScrapfallState }> {
  maxClients = MAX_PLAYERS;
  maxMessagesPerSecond = 20;
  state = new ScrapfallState();
  autoDispose = false;
  /**
   * How long an empty room stays open. Switching apps to send the invite link can drop a phone's
   * connection, and the link must still work afterwards.
   */
  keepEmptyMs = 10 * 60 * 1000;
  private closing: Delayed | null = null;

  messages = {
    ready: (client: Client, message: unknown) => {
      const player = this.state.players.get(client.sessionId);
      if (!player || this.state.phase !== 'lobby') return;
      player.ready = (message as { ready?: unknown } | null)?.ready === true;
    },
    pickBot: (client: Client, message: unknown) => {
      const player = this.state.players.get(client.sessionId);
      const bot = (message as { bot?: unknown } | null)?.bot;
      if (player && !player.ready && this.state.phase === 'lobby' && isBot(bot)) player.bot = bot;
    },
  };

  onCreate() {
    this.closeWhenUnused();
  }

  // Never trust what a phone sends: check every value.
  onJoin(client: Client, options?: Partial<JoinOptions>) {
    this.closing?.clear();
    const player = new Player();
    player.name = cleanName(options?.name);
    player.avatar = cleanAvatar(options?.avatar);
    player.bot = isBot(options?.bot) ? options.bot : 'scythe';
    this.state.players.set(client.sessionId, player);
  }

  onLeave(client: Client) {
    this.state.players.delete(client.sessionId);
    if (this.state.players.size === 0) this.closeWhenUnused();
  }

  private closeWhenUnused() {
    this.closing?.clear();
    this.closing = this.clock.setTimeout(() => void this.disconnect(), this.keepEmptyMs);
  }
}

function isBot(id: unknown): id is BotId {
  return typeof id === 'string' && Object.hasOwn(BOTS, id);
}
