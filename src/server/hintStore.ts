/** HintStore over Supabase's REST API (the profiles table, through spend_hint, and daily_scores). */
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
  };
}
