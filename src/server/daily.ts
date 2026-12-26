/**
 * The Daily Letter on the server: submit, leaderboard and the day-end recompute.
 *
 *   POST /api/daily/submit       one scored entry per player per UTC day
 *   GET  /api/daily/leaderboard  ?day=today (provisional) | yesterday (final)
 *   POST /api/daily/finalize     day-end recompute, called by the scheduled job
 *
 * Rules:
 *   - The app sends answers only. The day's letter and categories, which answers
 *     are accepted, every point and every rank are worked out here.
 *   - A score is provisional while its day is open, because rarity depends on
 *     everyone who plays. After the day ends, finalize() recomputes every score
 *     against the whole day and stores final_score and rank.
 *   - finalize() gives the same result however often it runs. The leaderboard
 *     also runs it for yesterday when the scheduled job has not, so a missed
 *     schedule delays nothing.
 *
 * Storage is behind DailyStore, so the rules are tested without a database.
 */
import {
  HINTS_PER_SCORED_DAILY,
  addDays,
  dailyRound,
  isDateString,
  rankDay,
  sanitizeDailyAnswers,
  scoreDay,
  utcDate,
  type Category,
  type DailyEntry,
  type DailyResult,
  type RankedResult,
  type StoredDailyAnswer,
} from '@/game';

import { sameToken } from './signSpeakProxy';

export interface DailyRow {
  userId: string;
  createdAt: string;
  answers: StoredDailyAnswer[];
  provisionalScore: number;
  finalScore: number | null;
  rank: number | null;
  streakMax: number;
}

export interface DailyStore {
  /** Everyone who played that day, oldest entry first. */
  listDay(date: string): Promise<DailyRow[]>;
  /** 'exists' when the player already has an entry for the day. */
  insert(date: string, row: Pick<DailyRow, 'userId' | 'answers' | 'provisionalScore' | 'streakMax'>): Promise<'ok' | 'exists'>;
  applyFinals(date: string, finals: { userId: string; finalScore: number; rank: number; streakMax: number }[]): Promise<void>;
  displayNames(userIds: string[]): Promise<Record<string, string>>;
  /** Adds hints to the player's balance. Optional: without it a scored play earns none. */
  grantHints?(userId: string, amount: number): Promise<void>;
}

export interface DailyOptions {
  /** Null when the server has no database access configured. */
  store: DailyStore | null;
  /** The id of the signed-in caller, or null. Throws when it cannot be checked. */
  authenticate: (request: Request) => Promise<string | null>;
  bank: readonly Category[];
  /** Shared secret for /api/daily/finalize. With none set, that route answers 500. */
  cronSecret?: string;
  now?: () => number;
}

export const LEADERBOARD_SIZE = 50;
/** A round started just before midnight UTC may be submitted this long into the next day. */
export const SUBMIT_GRACE_MS = 10 * 60 * 1000;
export const MAX_SUBMIT_BYTES = 20_000;
export const CRON_SECRET_HEADER = 'x-cron-secret';

function reply(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
}
function fail(status: number, code: string, message: string): Response {
  return reply(status, { error: { type: 'daily_error', code, message } });
}

/** Days that still take entries: today, and yesterday during the grace period. */
export function openDates(now: number): string[] {
  const today = utcDate(now);
  const sinceMidnight = now - Date.parse(`${today}T00:00:00Z`);
  return sinceMidnight < SUBMIT_GRACE_MS ? [today, addDays(today, -1)] : [today];
}

const toEntry = (row: Pick<DailyRow, 'userId' | 'createdAt' | 'answers'>): DailyEntry => ({
  userId: row.userId,
  createdAt: row.createdAt,
  answers: row.answers,
});

/** Every score and rank for a day, from the stored answers alone. */
export function recomputeDay(rows: readonly DailyRow[]): { results: Map<string, DailyResult>; ranks: RankedResult[] } {
  const scored = scoreDay(rows.map(toEntry));
  return { results: new Map(scored.map((r) => [r.userId, r])), ranks: rankDay(scored) };
}

export function createDailyHandlers(options: DailyOptions) {
  const now = options.now ?? Date.now;
  const { store } = options;

  const signedIn = async (request: Request): Promise<string | Response> => {
    try {
      return (await options.authenticate(request)) ?? fail(401, 'unauthorized', 'Sign in first.');
    } catch {
      return fail(502, 'upstream_error', 'Could not check your session.');
    }
  };

  /** Stores final scores and ranks for a finished day. Safe to run again. */
  const finalizeDay = async (db: DailyStore, date: string, rows: DailyRow[]) => {
    const { results, ranks } = recomputeDay(rows);
    await db.applyFinals(
      date,
      ranks.map((r) => ({ userId: r.userId, finalScore: r.score, rank: r.rank, streakMax: results.get(r.userId)?.streakMax ?? 0 })),
    );
    return { results, ranks };
  };

  return {
    async submit(request: Request): Promise<Response> {
      if (request.method !== 'POST') return fail(405, 'method_not_allowed', 'Use POST.');
      if (!store) return fail(500, 'not_configured', 'The Daily Letter is not set up on this server.');
      const userId = await signedIn(request);
      if (typeof userId !== 'string') return userId;

      let body: { date?: unknown; answers?: unknown };
      try {
        const text = await request.text();
        if (text.length > MAX_SUBMIT_BYTES) return fail(413, 'payload_too_large', 'That is too much to submit.');
        body = JSON.parse(text) as typeof body;
      } catch {
        return fail(400, 'bad_request', 'Send JSON.');
      }
      if (typeof body !== 'object' || body === null || !isDateString(body.date)) return fail(400, 'bad_request', 'Send the date you played.');
      const date = body.date;
      if (!openDates(now()).includes(date)) return fail(409, 'day_closed', 'That day is over. Play today\'s letter.');

      // The day's round is worked out here; anything the app says about it is ignored.
      const answers = sanitizeDailyAnswers(dailyRound(date, options.bank), body.answers);
      if (!answers) return fail(400, 'bad_request', 'The answers could not be read.');

      try {
        const rows = await store.listDay(date);
        if (rows.some((r) => r.finalScore !== null)) return fail(409, 'day_closed', 'That day is over. Play today\'s letter.');
        if (rows.some((r) => r.userId === userId)) return fail(409, 'already_played', 'You have already played today\'s letter.');

        const mine: DailyRow = { userId, createdAt: new Date(now()).toISOString(), answers, provisionalScore: 0, finalScore: null, rank: null, streakMax: 0 };
        const { results, ranks } = recomputeDay([...rows, mine]);
        const result = results.get(userId) as DailyResult;
        const stored = await store.insert(date, { userId, answers, provisionalScore: result.score, streakMax: result.streakMax });
        if (stored === 'exists') return fail(409, 'already_played', 'You have already played today\'s letter.');
        // A scored play earns a hint. The score is saved by now, so a failure here must not fail the submit.
        let hintsEarned = 0;
        if (store.grantHints) {
          try {
            await store.grantHints(userId, HINTS_PER_SCORED_DAILY);
            hintsEarned = HINTS_PER_SCORED_DAILY;
          } catch {
            // The player keeps their score and misses this hint.
          }
        }
        return reply(200, {
          date,
          final: false,
          score: result.score,
          streakMax: result.streakMax,
          rank: ranks.find((r) => r.userId === userId)?.rank ?? null,
          players: rows.length + 1,
          answers: result.answers,
          hintsEarned,
        });
      } catch {
        return fail(502, 'upstream_error', 'The score could not be saved. Try again.');
      }
    },

    async leaderboard(request: Request): Promise<Response> {
      if (request.method !== 'GET') return fail(405, 'method_not_allowed', 'Use GET.');
      if (!store) return fail(500, 'not_configured', 'The Daily Letter is not set up on this server.');
      const userId = await signedIn(request);
      if (typeof userId !== 'string') return userId;

      const day = new URL(request.url).searchParams.get('day') ?? 'today';
      if (day !== 'today' && day !== 'yesterday') return fail(400, 'bad_request', 'day must be today or yesterday.');
      const time = now();
      const date = day === 'today' ? utcDate(time) : addDays(utcDate(time), -1);

      try {
        const rows = await store.listDay(date);
        // Yesterday is closed once the grace period is over. If the scheduled job has not
        // stored the finals yet, do it now.
        const closed = day === 'yesterday' && !openDates(time).includes(date);
        const stored = rows.length > 0 && rows.every((r) => r.finalScore !== null && r.rank !== null);
        const { results, ranks } = closed && !stored && rows.length > 0 ? await finalizeDay(store, date, rows) : recomputeDay(rows);

        const top = ranks.slice(0, LEADERBOARD_SIZE);
        const names = await store.displayNames(top.map((r) => r.userId));
        const mine = ranks.find((r) => r.userId === userId);
        const myResult = results.get(userId);
        return reply(200, {
          date,
          final: closed,
          players: rows.length,
          top: top.map((r) => ({ rank: r.rank, name: names[r.userId] ?? 'Player', score: r.score, me: r.userId === userId })),
          me: mine && myResult ? { rank: mine.rank, score: mine.score, streakMax: myResult.streakMax, answers: myResult.answers } : null,
        });
      } catch {
        return fail(502, 'upstream_error', 'The leaderboard could not be loaded. Try again.');
      }
    },

    /** Day-end recompute. Body: {} for yesterday, or { "date": "YYYY-MM-DD" } for an earlier day. */
    async finalize(request: Request): Promise<Response> {
      if (request.method !== 'POST') return fail(405, 'method_not_allowed', 'Use POST.');
      const secret = options.cronSecret?.trim();
      if (!store || !secret) return fail(500, 'not_configured', 'The day-end job is not set up on this server.');
      if (!sameToken(request.headers.get(CRON_SECRET_HEADER) ?? '', secret)) return fail(401, 'unauthorized', 'Wrong or missing secret.');

      let date = addDays(utcDate(now()), -1);
      try {
        const body = (await request.json().catch(() => ({}))) as { date?: unknown } | null;
        if (body && body.date !== undefined) {
          if (!isDateString(body.date)) return fail(400, 'bad_request', 'date must be YYYY-MM-DD.');
          date = body.date;
        }
      } catch {
        return fail(400, 'bad_request', 'Send JSON.');
      }
      // Never a day that can still take entries, or one that has not happened.
      if (date >= utcDate(now()) || openDates(now()).includes(date)) return fail(409, 'day_open', 'That day is not over yet.');

      try {
        const rows = await store.listDay(date);
        if (rows.length > 0) await finalizeDay(store, date, rows);
        return reply(200, { date, players: rows.length, finalized: true });
      } catch {
        return fail(502, 'upstream_error', 'The day could not be finalized. Try again.');
      }
    },
  };
}
