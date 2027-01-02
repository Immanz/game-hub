import type { MatchResult } from '@game-hub/shared';

function getSupabaseConfig(): { url: string; serviceRoleKey: string } | null {
  const url = process.env.SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceRoleKey) return null;
  return { url: url.replace(/\/+$/, ''), serviceRoleKey };
}

/**
 * Persists a finished match and its player outcomes to Supabase (`matches` and `match_players`).
 * Safe no-op when `SUPABASE_URL` or `SUPABASE_SERVICE_ROLE_KEY` is unset.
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

  const headers = {
    'Content-Type': 'application/json',
    apikey: config.serviceRoleKey,
    Authorization: `Bearer ${config.serviceRoleKey}`,
  };

  const matchRes = await fetch(`${config.url}/rest/v1/matches`, {
    method: 'POST',
    headers: { ...headers, Prefer: 'return=minimal' },
    body: JSON.stringify({
      id: result.matchId,
      game,
      rounds: result.rounds,
    }),
  });

  if (!matchRes.ok) {
    console.error('[supabase] Failed to persist match:', matchRes.status, await matchRes.text());
    return false;
  }

  if (playerIds.length > 0) {
    const winners = new Set(result.winnerIds);
    const rows = playerIds.map((playerId) => ({
      match_id: result.matchId,
      player_id: playerId,
      won: winners.has(playerId),
    }));

    const playersRes = await fetch(`${config.url}/rest/v1/match_players`, {
      method: 'POST',
      headers: { ...headers, Prefer: 'return=minimal' },
      body: JSON.stringify(rows),
    });

    if (!playersRes.ok) {
      console.error(
        '[supabase] Failed to persist match_players:',
        playersRes.status,
        await playersRes.text(),
      );
      return false;
    }
  }

  return true;
}
