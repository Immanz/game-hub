import { defineRoom, defineServer } from 'colyseus';
import { ScrapfallRoom } from './rooms/ScrapfallRoom.ts';

export default defineServer({
  greet: false,
  rooms: { scrapfall: defineRoom(ScrapfallRoom) },
  express: (app) => {
    // Open this address to check that the server is awake.
    app.get('/health', (_req, res) => {
      res.json({ ok: true });
    });
  },
});
