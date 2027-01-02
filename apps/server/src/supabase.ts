import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { MatchResult } from "@game-hub/shared";

let client: SupabaseClient | null = null;

function getSupabaseClient(): SupabaseClient | null {
  if (client) return client;
  const url = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) return null;

  client = createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}

export async function persistMatchResult(result: MatchResult): Promise<boolean> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    console.log("[supabase] Skipped match persistence (missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY)");
    return true;
  }

  const { error } = await supabase.from("match_results").insert({
    room_id: result.roomId,
    winner_id: result.winnerId,
    catchphrase: result.catchphrase ?? null,
    placements: result.placements,
  });

  if (error) {
    console.error("[supabase] Failed to persist match result:", error.message);
    return false;
  }

  return true;
}

export async function updateMatchCatchphrase(roomId: string, catchphrase: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) return;

  const { error } = await supabase
    .from("match_results")
    .update({ catchphrase })
    .eq("room_id", roomId);

  if (error) {
    console.error("[supabase] Failed to update match catchphrase:", error.message);
  }
}
