import type { Game } from '../games/catalog';

export function GameView({ game }: { game: Game }) {
  return <iframe title={game.name} srcDoc={game.html} style={{ flex: 1, width: '100%', height: '100%', border: 0, background: game.screen }} />;
}
