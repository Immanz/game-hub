// Guest accounts in Supabase. Without the two settings in apps/web/.env, this does nothing.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Profile } from '@game-hub/shared';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** Is Supabase set up? */
export const hasSupabase = Boolean(url && key);

type Guest = { db: SupabaseClient; id: string };
let client: Promise<SupabaseClient> | null = null;
let guest: Promise<Guest> | null = null;

async function makeClient(address: string, publicKey: string) {
  const { createClient } = await import('@supabase/supabase-js');
  return createClient(address, publicKey);
}

/** Sign in as a guest, once. Supabase remembers the guest on this phone. */
async function signIn(address: string, publicKey: string): Promise<Guest> {
  client ??= makeClient(address, publicKey);
  const db = await client.catch((error) => {
    client = null; // The download failed. Try again next time.
    throw error;
  });
  const { data: saved } = await db.auth.getSession();
  if (saved.session) return { db, id: saved.session.user.id };
  const { data, error } = await db.auth.signInAnonymously();
  if (error) throw error;
  return { db, id: data.user!.id };
}

/** The signed-in guest, or null when Supabase is not set up. Fails when there is no internet. */
export async function getGuest(): Promise<Guest | null> {
  if (!url || !key) return null;
  guest ??= signIn(url, key).catch((error) => {
    guest = null; // Try again next time.
    throw error;
  });
  return guest;
}

/** Proof of the guest login for the match server, or null when Supabase is not set up. */
export async function loginToken(): Promise<string | null> {
  const me = await getGuest();
  const { data } = (await me?.db.auth.getSession()) ?? {};
  return data?.session?.access_token ?? null;
}

/** Copy the profile to Supabase. Gives false when it has to be tried again. */
async function saveOnline(profile: Profile): Promise<boolean> {
  try {
    const me = await getGuest();
    if (!me) return true;
    const { error } = await me.db
      .from('profiles')
      .upsert({ id: me.id, name: profile.name, avatar: profile.avatar });
    if (error) throw error;
    return true;
  } catch (error) {
    // Playing does not depend on this.
    console.warn('The profile was not saved online:', error);
    return false;
  }
}

const TRIES = 5;

/** Keep trying to save the profile online, and start again when the internet is back. Returns a stop function. */
export function syncProfile(profile: Profile) {
  let timer = 0,
    busy = false,
    saved = false,
    stopped = false;
  const save = async (triesLeft: number, wait: number) => {
    clearTimeout(timer);
    if (busy || saved || stopped) return;
    busy = true;
    saved = await saveOnline(profile);
    busy = false;
    if (!saved && !stopped && triesLeft > 1)
      timer = window.setTimeout(() => void save(triesLeft - 1, wait * 2), wait);
  };
  const start = () => void save(TRIES, 3000);
  addEventListener('online', start);
  start();
  return () => {
    stopped = true;
    clearTimeout(timer);
    removeEventListener('online', start);
  };
}
