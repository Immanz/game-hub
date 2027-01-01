import { GAME_CONSTANTS } from "@game-hub/shared";

const port = Number(process.env.PORT ?? 2567);

console.log(
  `[brawl-hub server] Ready on port ${port} | maxHP=${GAME_CONSTANTS.MAX_HEALTH} | map=${GAME_CONSTANTS.MAP_BOUNDS.maxX}x${GAME_CONSTANTS.MAP_BOUNDS.maxY}`
);
