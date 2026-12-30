/** MatchStore over Supabase's REST API (the matches and match_players tables, and the profiles table). */
import type { MatchAnswer } from '@/game';

import type { MatchPlayerRow, MatchRow, MatchStatus, MatchStore } from './matches';
import { UUID, type SupabaseServer } from './supabaseServer';

interface PlayerRecord {
  user_id: string;
  seat: number;
  joined_at: string;
  started_at: string | null;
  submitted_at: string | null;
  answers: MatchAnswer[] | null;
  score: number | null;
  rank: number | null;
}

interface MatchRecord {
  id: string;
  size: number;
  letter: string;
  category_ids: string[];
  status: MatchStatus;
  created_at: string;
  finished_at: string | null;
  begun_notice_at: string | null;
  finished_notice_at: string | null;
  match_players: PlayerRecord[];
}

const SELECT = 'id,size,letter,category_ids,status,created_at,finished_at,begun_notice_at,finished_notice_at,match_players(user_id,seat,joined_at,started_at,submitted_at,answers,score,rank)';

async function must(response: Response, what: string): Promise<Response> {
  if (!response.ok) throw new Error(`${what} failed with ${response.status}`);
  return response;
}

function uuid(value: string, what: string): string {
  if (!UUID.test(value)) throw new Error(`Not a ${what}`);
  return value;
}

const toPlayer = (r: PlayerRecord): MatchPlayerRow => ({
  userId: r.user_id,
  seat: r.seat,
  joinedAt: r.joined_at,
  startedAt: r.started_at,
  submittedAt: r.submitted_at,
  answers: Array.isArray(r.answers) ? r.answers : null,
  score: r.score,
  rank: r.rank,
});

const toMatch = (r: MatchRecord): MatchRow => ({
  id: r.id,
  size: r.size,
  letter: r.letter,
  categoryIds: Array.isArray(r.category_ids) ? r.category_ids.filter((id): id is string => typeof id === 'string') : [],
  status: r.status,
  createdAt: r.created_at,
  finishedAt: r.finished_at,
  begunNoticeAt: r.begun_notice_at ?? null,
  finishedNoticeAt: r.finished_notice_at ?? null,
  players: (Array.isArray(r.match_players) ? r.match_players : []).map(toPlayer),
});

export function createSupabaseMatchStore(db: SupabaseServer): MatchStore {
  return {
    async listForUser(userId, limit) {
      const mine = await must(
        await db.rest(`match_players?user_id=eq.${uuid(userId, 'user id')}&select=match_id&order=joined_at.desc&limit=${Math.max(1, Math.floor(limit))}`),
        'Reading matches',
      );
      const ids = ((await mine.json()) as { match_id: string }[]).map((r) => r.match_id).filter((id) => UUID.test(id));
      if (ids.length === 0) return [];
      const response = await must(await db.rest(`matches?id=in.(${ids.join(',')})&select=${SELECT}`), 'Reading matches');
      const byId = new Map(((await response.json()) as MatchRecord[]).map((r) => [r.id, toMatch(r)]));
      // Newest first, in the order the player joined them.
      return ids.flatMap((id) => byId.get(id) ?? []);
    },

    async get(matchId) {
      const response = await must(await db.rest(`matches?id=eq.${uuid(matchId, 'match id')}&select=${SELECT}&limit=1`), 'Reading the match');
      const rows = (await response.json()) as MatchRecord[];
      return rows[0] ? toMatch(rows[0]) : null;
    },

    async joinOrCreate(userId, size, fresh, fillAfter) {
      const response = await must(
        await db.rest('rpc/join_match', {
          method: 'POST',
          body: JSON.stringify({
            p_user: uuid(userId, 'user id'),
            p_size: size,
            p_letter: fresh.letter,
            p_category_ids: fresh.categoryIds,
            p_fill_after: fillAfter,
          }),
        }),
        'Joining a match',
      );
      const id = (await response.json()) as unknown;
      if (typeof id !== 'string' || !UUID.test(id)) throw new Error('Joining a match returned no match id');
      return id;
    },

    async markStarted(matchId, userId, at) {
      await must(
        await db.rest(`match_players?match_id=eq.${uuid(matchId, 'match id')}&user_id=eq.${uuid(userId, 'user id')}&started_at=is.null`, {
          method: 'PATCH',
          headers: { Prefer: 'return=minimal' },
          body: JSON.stringify({ started_at: at }),
        }),
        'Starting the round',
      );
    },

    async saveAnswers(matchId, userId, answers, at) {
      const response = await must(
        await db.rest(`match_players?match_id=eq.${uuid(matchId, 'match id')}&user_id=eq.${uuid(userId, 'user id')}&submitted_at=is.null&select=user_id`, {
          method: 'PATCH',
          headers: { Prefer: 'return=representation' },
          body: JSON.stringify({ answers, submitted_at: at }),
        }),
        'Saving the answers',
      );
      // No row changed: the answers were already in.
      const rows = (await response.json()) as unknown[];
      return Array.isArray(rows) && rows.length > 0 ? 'ok' : 'exists';
    },

    async close(matchId, status, rows) {
      await must(
        await db.rest('rpc/close_match', {
          method: 'POST',
          body: JSON.stringify({
            p_match: uuid(matchId, 'match id'),
            p_status: status,
            p_rows: rows.map((r) => ({ user_id: r.userId, score: r.score, rank: r.rank })),
          }),
        }),
        'Closing the match',
      );
    },

    async claimNotice(matchId, notice) {
      const column = notice === 'begun' ? 'begun_notice_at' : 'finished_notice_at';
      const response = await must(
        await db.rest(`matches?id=eq.${uuid(matchId, 'match id')}&${column}=is.null&select=id`, {
          method: 'PATCH',
          headers: { Prefer: 'return=representation' },
          body: JSON.stringify({ [column]: new Date().toISOString() }),
        }),
        'Marking the notification',
      );
      // No row changed: another request has sent it.
      const rows = (await response.json()) as unknown[];
      return Array.isArray(rows) && rows.length > 0;
    },

    async displayNames(userIds) {
      const ids = userIds.filter((id) => UUID.test(id));
      if (ids.length === 0) return {};
      const response = await must(await db.rest(`profiles?id=in.(${ids.join(',')})&select=id,display_name`), 'Reading display names');
      const rows = (await response.json()) as { id: string; display_name: string }[];
      return Object.fromEntries(rows.map((r) => [r.id, r.display_name]));
    },
  };
}
