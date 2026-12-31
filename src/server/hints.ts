/**
 * Hints on the server.
 *
 *   POST /api/hints/spend   { "categoryId": "...", "letter": "B", "used": ["Bear"] }
 *        -> { "answer": "Banana", "balance": 2 }
 *
 * Rules:
 *   - The caller must be signed in. Whose balance it is comes from the session
 *     token, never from the request.
 *   - The answer is looked up first. When the list has none for that category
 *     and letter, nothing is spent. The same when the player already gave that
 *     answer for another category (`used`), since it would not score.
 *   - Spending is one database statement that only succeeds when the player has
 *     a hint, so a balance cannot go below zero.
 *   - No hints in a scored Daily Letter round. A player who has not yet played
 *     an open day is refused a hint for that day's letter and categories, so
 *     hints cannot buy leaderboard points. After their scored play (or for any
 *     other letter and category) hints work as usual.
 *   - No hints in a multiplayer match either. While a player has a match round
 *     started and not yet submitted, they are refused a hint for that round's
 *     letter and categories.
 *
 * Storage is behind HintStore, so the rules are tested without a database.
 */
import { ALPHABET, answerKey, dailyRound, hintAnswerFor, type Category, type HintAnswers } from '@/game';

import { openDates } from './daily';
import { ROUND_WINDOW_MS } from './matches';

export interface HintStore {
  /** Takes one hint. The balance afterwards, or null when the player had none. */
  spend(userId: string): Promise<number | null>;
  /** The player has a scored Daily Letter entry for that day. */
  hasDailyEntry(userId: string, date: string): Promise<boolean>;
  /**
   * The player has a match round with this letter and category that they started
   * after `startedAfter` and have not submitted. Optional: without it, matches are not checked.
   */
  hasMatchRoundInPlay?(userId: string, letter: string, categoryId: string, startedAfter: string): Promise<boolean>;
}

export interface HintOptions {
  /** Null when the server has no database access configured. */
  store: HintStore | null;
  /** The id of the signed-in caller, or null. Throws when it cannot be checked. */
  authenticate: (request: Request) => Promise<string | null>;
  bank: readonly Category[];
  answers: HintAnswers;
  now?: () => number;
}

export const MAX_HINT_BYTES = 2_000;

function reply(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
}
function fail(status: number, code: string, message: string): Response {
  return reply(status, { error: { type: 'hint_error', code, message } });
}

export function createHintHandlers(options: HintOptions) {
  const now = options.now ?? Date.now;
  const { store } = options;
  const known = new Set(options.bank.map((c) => c.id));

  return {
    async spend(request: Request): Promise<Response> {
      if (request.method !== 'POST') return fail(405, 'method_not_allowed', 'Use POST.');
      if (!store) return fail(500, 'not_configured', 'Hints are not set up on this server.');

      let userId: string | null;
      try {
        userId = await options.authenticate(request);
      } catch {
        return fail(502, 'upstream_error', 'Could not check your session.');
      }
      if (!userId) return fail(401, 'unauthorized', 'Sign in first.');

      let body: { categoryId?: unknown; letter?: unknown; used?: unknown };
      try {
        const text = await request.text();
        if (text.length > MAX_HINT_BYTES) return fail(413, 'payload_too_large', 'That is too much to send.');
        body = JSON.parse(text) as typeof body;
      } catch {
        return fail(400, 'bad_request', 'Send JSON.');
      }
      if (typeof body !== 'object' || body === null) return fail(400, 'bad_request', 'Send the category and the letter.');
      const { categoryId } = body;
      const letter = typeof body.letter === 'string' ? body.letter.trim().toUpperCase() : '';
      if (typeof categoryId !== 'string' || !known.has(categoryId) || !ALPHABET.includes(letter)) {
        return fail(400, 'bad_request', 'Send a category from the game and a letter from A to Z.');
      }

      const answer = hintAnswerFor(options.answers, categoryId, letter);
      if (answer === null) return fail(404, 'no_hint', 'There is no hint for this one. No hint was used.');
      // Optional: older versions of the app do not send it.
      const used = Array.isArray(body.used) ? body.used.filter((u): u is string => typeof u === 'string') : [];
      if (used.some((u) => answerKey(u) === answerKey(answer))) {
        return fail(409, 'hint_already_used', 'The hint is an answer you already gave. No hint was used.');
      }

      try {
        for (const date of openDates(now())) {
          const round = dailyRound(date, options.bank);
          const inDaily = round.letter === letter && round.categories.some((c) => c.id === categoryId);
          if (inDaily && !(await store.hasDailyEntry(userId, date))) {
            return fail(409, 'daily_in_play', 'Hints cannot be used for today\'s Daily Letter until you have played it.');
          }
        }
        if (await store.hasMatchRoundInPlay?.(userId, letter, categoryId, new Date(now() - ROUND_WINDOW_MS).toISOString())) {
          return fail(409, 'match_in_play', 'Hints cannot be used in a multiplayer match.');
        }
        const balance = await store.spend(userId);
        if (balance === null) return fail(409, 'no_hints', 'You have no hints left.');
        return reply(200, { answer, balance });
      } catch {
        return fail(502, 'upstream_error', 'The hint could not be used. Try again.');
      }
    },
  };
}
