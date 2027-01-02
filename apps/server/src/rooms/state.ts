import { schema, t, type SchemaType } from '@colyseus/schema';

// Everyone in the room can see everything in here. Never put a player's secret move in it.

export const Player = schema(
  {
    name: t.string(),
    avatar: t.string(),
    bot: t.string(),
    ready: t.boolean().default(false),
    /** False while this player's internet is gone and the seat is being held for them. */
    connected: t.boolean().default(true),
  },
  'Player',
);
export type Player = SchemaType<typeof Player>;

export const ScrapfallState = schema(
  {
    phase: t.string().default('lobby'),
    players: t.map(Player),
  },
  'ScrapfallState',
);
export type ScrapfallState = SchemaType<typeof ScrapfallState>;
