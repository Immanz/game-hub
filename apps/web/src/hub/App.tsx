// The hub: it knows who is playing and which screen to show.
import { useEffect, useState } from 'react';
import { HomeScreen } from './HomeScreen.tsx';
import { PracticeScreen } from './PracticeScreen.tsx';
import { ProfileScreen } from './ProfileScreen.tsx';
import { RoomScreen } from './RoomScreen.tsx';
import { loadProfile, saveProfile } from './profile.ts';
import { leaveRoom } from './rooms.ts';
import { go, readRoute, usePath } from './router.ts';
import { syncProfile } from './supabase.ts';

export function App() {
  const route = readRoute(usePath());
  const [profile, setProfile] = useState(loadProfile);

  useEffect(() => {
    if (profile) void syncProfile(profile);
  }, [profile]);

  // Give the seat back when you walk away from a room.
  useEffect(() => {
    if (route.screen !== 'room') leaveRoom();
  }, [route.screen]);

  // Someone who opens an invite link picks a name first, then lands in the room.
  if (!profile || route.screen === 'profile') {
    return (
      <ProfileScreen
        profile={profile}
        onSave={(next) => {
          saveProfile(next);
          setProfile(next);
          if (route.screen === 'profile') go('/');
        }}
      />
    );
  }
  if (route.screen === 'room') return <RoomScreen key={route.id} id={route.id} profile={profile} />;
  if (route.screen === 'practice') return <PracticeScreen profile={profile} />;
  return <HomeScreen profile={profile} />;
}
