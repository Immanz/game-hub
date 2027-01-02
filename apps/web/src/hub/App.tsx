// The hub: it knows who is playing and which screen to show.
import { useEffect, useState } from 'react';
import type { Profile } from '@game-hub/shared';
import { DesignsScreen } from './DesignsScreen.tsx';
import { HomeScreen } from './HomeScreen.tsx';
import { PracticeScreen } from './PracticeScreen.tsx';
import { ProfileScreen } from './ProfileScreen.tsx';
import { RoomScreen } from './RoomScreen.tsx';
import { loadProfile, saveProfile } from './profile.ts';
import { NO_ROOMS, hasRooms, leaveRoom } from './rooms.ts';
import { go, readRoute, usePath, type Route } from './router.ts';
import { syncProfile } from './supabase.ts';
import { Trouble } from './Trouble.tsx';
import { Page } from './ui.tsx';
import { UpdateNotice } from './UpdateNotice.tsx';

export function App() {
  const route = readRoute(usePath());
  const [profile, setProfile] = useState(loadProfile);

  useEffect(() => {
    if (profile) return syncProfile(profile);
  }, [profile]);

  // Give the seat back when you walk away from a room.
  useEffect(() => {
    if (route.screen !== 'room') leaveRoom();
  }, [route.screen]);

  return (
    <>
      <Trouble>
        <Screen route={route} profile={profile} onProfile={setProfile} />
      </Trouble>
      <UpdateNotice quiet={route.screen !== 'home'} />
    </>
  );
}

type ScreenProps = { route: Route; profile: Profile | null; onProfile(profile: Profile): void };

function Screen({ route, profile, onProfile }: ScreenProps) {
  if (route.screen === 'designs') return <DesignsScreen />;
  // Someone who opens an invite link picks a name first, then lands in the room.
  if (!profile || route.screen === 'profile') {
    return (
      <ProfileScreen
        profile={profile}
        onSave={(next) => {
          saveProfile(next);
          onProfile(next);
          if (route.screen === 'profile') go('/');
        }}
      />
    );
  }
  if (route.screen === 'room' && !hasRooms) {
    return (
      <Page title="Room" back>
        <p role="status" className="mt-4">
          {NO_ROOMS}
        </p>
      </Page>
    );
  }
  if (route.screen === 'room') return <RoomScreen key={route.id} id={route.id} profile={profile} />;
  if (route.screen === 'practice') return <PracticeScreen profile={profile} />;
  return <HomeScreen profile={profile} />;
}
