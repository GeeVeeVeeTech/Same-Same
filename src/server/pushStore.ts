/** PushStore over Supabase's REST API (the push_tokens table). */
import type { PushStore } from './push';
import { UUID, type SupabaseServer } from './supabaseServer';

async function must(response: Response, what: string): Promise<Response> {
  if (!response.ok) throw new Error(`${what} failed with ${response.status}`);
  return response;
}

function uuid(value: string): string {
  if (!UUID.test(value)) throw new Error('Not a user id');
  return value;
}

export function createSupabasePushStore(db: SupabaseServer): PushStore {
  const drop = (filter: string, what: string) => db.rest(`push_tokens?${filter}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } }).then((r) => must(r, what));
  return {
    async saveToken(userId, token, platform) {
      await must(
        await db.rest('push_tokens?on_conflict=token', {
          method: 'POST',
          headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: JSON.stringify({ token, user_id: uuid(userId), platform, updated_at: new Date().toISOString() }),
        }),
        'Saving the push token',
      );
    },

    async removeToken(userId, token) {
      await drop(`token=eq.${encodeURIComponent(token)}&user_id=eq.${uuid(userId)}`, 'Removing the push token');
    },

    async tokensFor(userIds) {
      const ids = userIds.filter((id) => UUID.test(id));
      if (ids.length === 0) return [];
      const response = await must(await db.rest(`push_tokens?user_id=in.(${ids.join(',')})&select=token`), 'Reading push tokens');
      return ((await response.json()) as { token: string }[]).map((r) => r.token);
    },

    async dropTokens(tokens) {
      for (const token of tokens) await drop(`token=eq.${encodeURIComponent(token)}`, 'Removing a dead push token');
    },
  };
}
