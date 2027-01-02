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

export async function syncProfile(profile: Profile) {
  try {
    const me = await getGuest();
    if (!me) return;
    const { error } = await me.db
      .from('profiles')
      .upsert({ id: me.id, name: profile.name, avatar: profile.avatar });
    if (error) throw error;
  } catch (error) {
    // Playing does not depend on this.
    console.warn('The profile was not saved online:', error);
  }
}
