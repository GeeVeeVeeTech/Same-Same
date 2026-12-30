/** HintStore over Supabase's REST API (the profiles table, through spend_hint, daily_scores and the match tables). */
import type { HintStore } from './hints';
import { UUID, type SupabaseServer } from './supabaseServer';

/** Adds hints to a player's balance (grant_hints). Throws when it could not be done. */
export async function grantHints(db: SupabaseServer, userId: string, amount: number): Promise<void> {
  if (!UUID.test(userId)) throw new Error('Not a user id');
  const response = await db.rest('rpc/grant_hints', { method: 'POST', body: JSON.stringify({ p_user: userId, p_amount: amount }) });
  if (!response.ok) throw new Error(`Granting hints failed with ${response.status}`);
}

export function createSupabaseHintStore(db: SupabaseServer): HintStore {
  return {
    async spend(userId) {
      if (!UUID.test(userId)) throw new Error('Not a user id');
      const response = await db.rest('rpc/spend_hint', { method: 'POST', body: JSON.stringify({ p_user: userId }) });
      if (!response.ok) throw new Error(`Spending a hint failed with ${response.status}`);
      const balance = (await response.json()) as unknown;
      return typeof balance === 'number' && Number.isFinite(balance) ? balance : null;
    },

    async hasDailyEntry(userId, date) {
      if (!UUID.test(userId)) throw new Error('Not a user id');
      const response = await db.rest(`daily_scores?date=eq.${date}&user_id=eq.${userId}&select=user_id&limit=1`);
      if (!response.ok) throw new Error(`Reading daily scores failed with ${response.status}`);
      const rows = (await response.json()) as unknown[];
      return Array.isArray(rows) && rows.length > 0;
    },

    async hasMatchRoundInPlay(userId, letter, categoryId, startedAfter) {
      if (!UUID.test(userId) || !/^[A-Z]$/.test(letter)) throw new Error('Not a user id or a letter');
      const response = await db.rest(
        `match_players?user_id=eq.${userId}&submitted_at=is.null&started_at=gt.${encodeURIComponent(startedAfter)}` +
          `&select=matches!inner(letter,category_ids,status)&matches.letter=eq.${letter}&matches.status=in.(open,full)`,
      );
      if (!response.ok) throw new Error(`Reading matches failed with ${response.status}`);
      const rows = (await response.json()) as { matches?: { category_ids?: unknown } | null }[];
      return Array.isArray(rows) && rows.some((r) => Array.isArray(r.matches?.category_ids) && r.matches.category_ids.includes(categoryId));
    },
  };
}
