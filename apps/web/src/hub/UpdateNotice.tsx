/// <reference types="vite-plugin-pwa/react" />
// Saves the app on the phone so it opens with no internet, and says when a new version is ready.
import { useEffect } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { look, picture, type LookId } from '../looks.ts';

/** Save the rest of the chosen design, so a battle can start offline even if none was played before. */
async function saveDesign(id: LookId) {
  const files = ['bg', 'body', 'body-rival', 'arm', 'platform', 'fire'].map((file) => picture(id, file));
  try {
    await navigator.serviceWorker.ready; // The app itself goes first.
    const saved = await caches.open('looks-and-fonts'); // The same name as in vite.config.ts.
    await Promise.all(files.map(async (file) => (await saved.match(file)) ?? saved.add(file)));
  } catch {
    // No internet or no space. It tries again the next time the app opens.
  }
}

export function UpdateNotice({ quiet }: { quiet: boolean }) {
  const {
    needRefresh: [ready],
    updateServiceWorker,
  } = useRegisterSW({ immediate: false }); // Only after the page itself has loaded.
  useEffect(() => {
    if (import.meta.env.PROD) void saveDesign(look);
  }, [look]);

  // Never cover a room or a battle with this. It waits until the player is back on the home screen.
  if (!ready || quiet) return null;
  return (
    <button
      onClick={() => void updateServiceWorker()}
      className="fixed inset-x-5 bottom-[max(1rem,env(safe-area-inset-bottom))] mx-auto min-h-11 max-w-sm rounded-xl border-2 border-mint/50 bg-panel px-4 text-sm font-bold text-mint"
    >
      New version ready, tap to update
    </button>
  );
}
