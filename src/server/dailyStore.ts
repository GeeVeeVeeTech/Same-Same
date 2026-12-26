/** DailyStore over Supabase's REST API (the daily_scores table and the profiles table). */
import type { StoredDailyAnswer } from '@/game';

import type { DailyRow, DailyStore } from './daily';
import { grantHints } from './hintStore';
import { UUID, type SupabaseServer } from './supabaseServer';

const PAGE = 1000;

interface Row {
  user_id: string;
  created_at: string;
  answers: StoredDailyAnswer[];
  provisional_score: number;
  final_score: number | null;
  rank: number | null;
  streak_max: number;
}

async function must(response: Response, what: string): Promise<Response> {
  if (!response.ok) throw new Error(`${what} failed with ${response.status}`);
  return response;
}

export function createSupabaseDailyStore(db: SupabaseServer): DailyStore {
  return {
    async listDay(date) {
      const out: DailyRow[] = [];
      for (let offset = 0; ; offset += PAGE) {
        const response = await must(
          await db.rest(
            `daily_scores?date=eq.${date}&select=user_id,created_at,answers,provisional_score,final_score,rank,streak_max&order=created_at.asc,user_id.asc&limit=${PAGE}&offset=${offset}`,
          ),
          'Reading daily scores',
        );
        const rows = (await response.json()) as Row[];
        for (const r of rows) {
          out.push({
            userId: r.user_id,
            createdAt: r.created_at,
            answers: Array.isArray(r.answers) ? r.answers : [],
            provisionalScore: r.provisional_score,
            finalScore: r.final_score,
            rank: r.rank,
            streakMax: r.streak_max,
          });
        }
        if (rows.length < PAGE) return out;
      }
    },

    async insert(date, row) {
      const response = await db.rest('daily_scores', {
        method: 'POST',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({
          user_id: row.userId,
          date,
          provisional_score: row.provisionalScore,
          streak_max: row.streakMax,
          answers: row.answers,
        }),
      });
      // 409: the (user_id, date) row is already there.
      if (response.status === 409) return 'exists';
      await must(response, 'Saving the daily score');
      return 'ok';
    },

    async applyFinals(date, finals) {
      await must(
        await db.rest('rpc/apply_daily_finals', {
          method: 'POST',
          body: JSON.stringify({
            p_date: date,
            p_rows: finals.map((f) => ({ user_id: f.userId, final_score: f.finalScore, rank: f.rank, streak_max: f.streakMax })),
          }),
        }),
        'Storing final scores',
      );
    },

    grantHints: (userId, amount) => grantHints(db, userId, amount),

    async displayNames(userIds) {
      const ids = userIds.filter((id) => UUID.test(id));
      if (ids.length === 0) return {};
      const response = await must(await db.rest(`profiles?id=in.(${ids.join(',')})&select=id,display_name`), 'Reading display names');
      const rows = (await response.json()) as { id: string; display_name: string }[];
      return Object.fromEntries(rows.map((r) => [r.id, r.display_name]));
    },
  };
}
