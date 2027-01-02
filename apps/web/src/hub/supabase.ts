// Guest accounts in Supabase. Without the two settings in apps/web/.env, this does nothing.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Profile } from '@game-hub/shared';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

let guest: Promise<{ db: SupabaseClient; id: string }> | null = null;

/** Sign in as a guest, once. Supabase remembers the guest on this phone. */
async function signIn(address: string, publicKey: string) {
  const { createClient } = await import('@supabase/supabase-js');
  const db = createClient(address, publicKey);
  const { data: saved } = await db.auth.getSession();
  if (saved.session) return { db, id: saved.session.user.id };
  const { data, error } = await db.auth.signInAnonymously();
  if (error) throw error;
  return { db, id: data.user!.id };
}

export async function syncProfile(profile: Profile) {
  if (!url || !key) return;
  try {
    guest ??= signIn(url, key);
    const { db, id } = await guest;
    const { error } = await db.from('profiles').upsert({ id, name: profile.name, avatar: profile.avatar });
    if (error) throw error;
  } catch (error) {
    guest = null; // Try again next time. Playing does not depend on this.
    console.warn('The profile was not saved online:', error);
  }
}
