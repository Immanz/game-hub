import { WebView } from 'react-native-webview';
import type { Game } from '../games/catalog';

// The address is only a label that lets a game remember its settings. Nothing is loaded from it.
const HOME = 'https://game-hub.invalid/';

export function GameView({ game }: { game: Game }) {
  return (
    <WebView
      source={{ html: game.html, baseUrl: `${HOME}${game.id}/` }}
      originWhitelist={['*']}
      onShouldStartLoadWithRequest={r => r.url.startsWith(HOME) || r.url === 'about:blank'}
      setSupportMultipleWindows={false}
      bounces={false}
      overScrollMode="never"
      textInteractionEnabled={false}
      style={{ flex: 1, backgroundColor: game.screen }}
    />
  );
}
