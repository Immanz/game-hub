import type { MatchResult } from '@game-hub/shared';

/** Give up on a request after this long, so a slow database never holds up a room. */
const ANSWER_MS = 10_000;

function getSupabaseConfig(): { url: string; serviceRoleKey: string } | null {
  const url = process.env.SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceRoleKey) return null;
  return { url: url.replace(/\/+$/, ''), serviceRoleKey };
}

/**
 * Persists a finished match and its player outcomes to Supabase (`matches` and `match_players`).
 * Safe no-op when `SUPABASE_URL` or `SUPABASE_SERVICE_ROLE_KEY` is unset.
 *
 * Never throws: gives `false` when something was not saved. Calling it again with the same match is safe,
 * because rows that are already there are skipped.
 *
 * `result.matchId` and `playerIds` must be UUIDs, and the players need a row in `profiles`.
 */
export async function persistMatchResult(
  game: string,
  result: MatchResult,
  playerIds: string[],
): Promise<boolean> {
  const config = getSupabaseConfig();
  if (!config) {
    console.log('[supabase] Skipped match persistence (missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY)');
    return true;
  }

  const insert = async (table: string, rows: object) => {
    const response = await fetch(`${config.url}/rest/v1/${table}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: config.serviceRoleKey,
        Authorization: `Bearer ${config.serviceRoleKey}`,
        Prefer: 'return=minimal,resolution=ignore-duplicates',
      },
      body: JSON.stringify(rows),
      signal: AbortSignal.timeout(ANSWER_MS),
    });
    if (!response.ok) throw new Error(`${table}: ${response.status} ${await response.text()}`);
  };

  try {
    await insert('matches', { id: result.matchId, game, rounds: result.rounds });
    if (playerIds.length > 0) {
      const winners = new Set(result.winnerIds);
      await insert(
        'match_players',
        playerIds.map((playerId) => ({
          match_id: result.matchId,
          player_id: playerId,
          won: winners.has(playerId),
        })),
      );
    }
    return true;
  } catch (error) {
    console.error('[supabase] Failed to persist match:', error);
    return false;
  }
}
