/**
 * Turn-based multiplayer on the server: matches against random opponents.
 *
 *   POST /api/matches/find     { "mode": "1v1" | "group" }  join the waiting match of that mode, or open one
 *   GET  /api/matches/list                                  the caller's matches, newest first
 *   GET  /api/matches/detail   ?id=<match id>               one match; everyone's answers once it is finished
 *   POST /api/matches/start    { "matchId": "..." }         reveals the round and starts the caller's clock
 *   POST /api/matches/submit   { "matchId": "...", "answers": [{ "categoryId": "...", "text": "..." }] }
 *
 * How a match goes:
 *   1. A match has one letter and one set of categories, and 2 seats (1v1) or
 *      4 (group). Each mode has its own queue: find puts the caller in the
 *      oldest waiting match of that mode, or opens a new one. Players choose
 *      the mode, never the opponent.
 *   2. The match waits up to FILL_WINDOW_MS for players. It begins as soon as
 *      every seat is taken, or when that time is up with whoever has joined.
 *   3. Then every player plays the same timed round, whenever they like.
 *      start reveals the letter and the categories; submit sends the answers.
 *      One round per player.
 *   4. When every player has played, the answers are compared and answers that
 *      two players both gave cancel (src/game/multiplayer.ts).
 *
 * Deadlines, so a match always ends:
 *   - FILL_WINDOW_MS after it was opened, a match stops taking players. With
 *     two or more it begins with those; with one it is cancelled, and the
 *     player is told nobody is available right now.
 *   - A player has PLAY_WINDOW_MS after joining to start their round.
 *   - Once started, the answers must arrive within ROUND_WINDOW_MS. That is
 *     the round's timer plus room for signing, which stops the clock.
 *   - A player who misses either deadline scores 0 and the match goes on
 *     without them.
 * Nothing runs on a schedule: a match is settled the next time one of its
 * players asks about it. Settling gives the same result however often it runs.
 *
 * Rules:
 *   - The app sends answers only. Which answers are accepted, every point and
 *     every rank are worked out here.
 *   - Nobody sees the letter or the categories before they start, or anyone
 *     else's answers before the match is finished.
 *   - Other players are shown by display name and seat. Account ids never
 *     leave the server.
 *
 * Storage is behind MatchStore, so the rules are tested without a database.
 */
import {
  DEFAULT_ROUND_CONFIG,
  MATCH_MODE_SEATS,
  MATCH_TIMER_SECONDS,
  blankMatchAnswers,
  createRound,
  isMatchMode,
  matchModeFor,
  rankMatch,
  sanitizeMatchAnswers,
  scoreMatch,
  type Category,
  type MatchAnswer,
  type MatchAnswerStatus,
  type MatchMode,
  type Rng,
  type Round,
} from '@/game';

import type { PushMessage } from './push';
import { UUID } from './supabaseServer';

export type MatchStatus = 'open' | 'full' | 'finished' | 'cancelled';

export interface MatchPlayerRow {
  userId: string;
  /** 1 to the match's size. */
  seat: number;
  joinedAt: string;
  startedAt: string | null;
  submittedAt: string | null;
  /** Null until the player submits. */
  answers: MatchAnswer[] | null;
  /** Set when the match is finished. */
  score: number | null;
  rank: number | null;
}

export interface MatchRow {
  id: string;
  size: number;
  letter: string;
  categoryIds: string[];
  status: MatchStatus;
  createdAt: string;
  finishedAt: string | null;
  /** When the players were told the match had begun, and that it had finished. Null until then. */
  begunNoticeAt: string | null;
  finishedNoticeAt: string | null;
  players: MatchPlayerRow[];
}

export type MatchNotice = 'begun' | 'finished';

export interface MatchStore {
  /** The player's matches, newest first. */
  listForUser(userId: string, limit: number): Promise<MatchRow[]>;
  get(matchId: string): Promise<MatchRow | null>;
  /**
   * Seats the player in the oldest waiting match with `size` seats opened
   * after `fillAfter`, or opens a new match with `fresh`. When they are already
   * in such a match, that one. Returns the match id.
   */
  joinOrCreate(userId: string, size: number, fresh: { letter: string; categoryIds: string[] }, fillAfter: string): Promise<string>;
  /** Records when the player started. Does nothing when they already have. */
  markStarted(matchId: string, userId: string, at: string): Promise<void>;
  /** 'exists' when the player has already submitted. */
  saveAnswers(matchId: string, userId: string, answers: MatchAnswer[], at: string): Promise<'ok' | 'exists'>;
  /** Ends a match and stores the scores. Does nothing when it has already ended. */
  close(matchId: string, status: 'finished' | 'cancelled', rows: { userId: string; score: number; rank: number }[]): Promise<void>;
  displayNames(userIds: string[]): Promise<Record<string, string>>;
  /** Marks a notification as sent. False when it already was: only the first caller sends it. */
  claimNotice(matchId: string, notice: MatchNotice): Promise<boolean>;
}

export interface MatchOptions {
  /** Null when the server has no database access configured. */
  store: MatchStore | null;
  /** The id of the signed-in caller, or null. Throws when it cannot be checked. */
  authenticate: (request: Request) => Promise<string | null>;
  bank: readonly Category[];
  now?: () => number;
  /** Picks the letter and categories of a new match. */
  rng?: Rng;
  /** Sends a push notification to players' phones (src/server/push.ts). Without it, none are sent. */
  notify?: (userIds: string[], message: PushMessage) => Promise<void>;
}

const HOUR = 60 * 60 * 1000;
/** How long a match waits for players before it begins with those it has. */
export const FILL_WINDOW_MS = 2 * 60 * 1000;
export const PLAY_WINDOW_MS = 24 * HOUR;
export const ROUND_WINDOW_MS = 15 * 60 * 1000;
/** Matches a player can have going at once. */
export const MAX_ACTIVE_MATCHES = 5;
export const MATCH_LIST_SIZE = 20;
export const MAX_MATCH_BYTES = 20_000;

function reply(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
}
function fail(status: number, code: string, message: string): Response {
  return reply(status, { error: { type: 'match_error', code, message } });
}

const iso = (time: number) => new Date(time).toISOString();

/**
 * Where a player is in a match:
 *   waiting  joined, not started yet       playing  started, answers not in yet
 *   done     answers are in                forfeit  missed a deadline, scores 0
 */
export type SeatState = 'waiting' | 'playing' | 'done' | 'forfeit';

export function seatState(player: Pick<MatchPlayerRow, 'joinedAt' | 'startedAt' | 'submittedAt'>, now: number): SeatState {
  if (player.submittedAt) return 'done';
  if (player.startedAt) return now > Date.parse(player.startedAt) + ROUND_WINDOW_MS ? 'forfeit' : 'playing';
  return now > Date.parse(player.joinedAt) + PLAY_WINDOW_MS ? 'forfeit' : 'waiting';
}

/** The match takes no more players: it is full or over, or its time to fill has run out. */
export function closedToJoining(match: Pick<MatchRow, 'status' | 'createdAt'>, now: number): boolean {
  return match.status !== 'open' || now >= Date.parse(match.createdAt) + FILL_WINDOW_MS;
}

/** What should happen to a match now: nothing, cancel it (nobody joined in time), or finish and score it. */
export function dueAction(match: MatchRow, now: number): 'none' | 'cancel' | 'finish' {
  if (match.status === 'finished' || match.status === 'cancelled') return 'none';
  if (!closedToJoining(match, now)) return 'none';
  if (match.players.length < 2) return 'cancel';
  return match.players.every((p) => ['done', 'forfeit'].includes(seatState(p, now))) ? 'finish' : 'none';
}

/** The match's round, from the bank. Categories the bank no longer has are left out. */
export function matchRound(match: Pick<MatchRow, 'id' | 'letter' | 'categoryIds'>, bank: readonly Category[]): Round {
  const byId = new Map(bank.map((c) => [c.id, c]));
  return {
    id: `match-${match.id}`,
    letter: match.letter,
    categories: match.categoryIds.flatMap((id) => byId.get(id) ?? []),
    timerSeconds: MATCH_TIMER_SECONDS,
  };
}

const bySeat = (players: readonly MatchPlayerRow[]) => [...players].sort((a, b) => a.seat - b.seat);

/** Every player's score and rank, from the stored answers alone. A player with no answers scores 0. */
export function scoreMatchRow(match: MatchRow, round: Round) {
  const players = bySeat(match.players);
  const results = scoreMatch(
    round,
    players.map((p) => ({ playerId: p.userId, answers: p.answers ?? blankMatchAnswers(round) })),
  );
  return { players, results, ranks: rankMatch(results) };
}

export interface MatchResultAnswer {
  categoryId: string;
  text: string;
  status: MatchAnswerStatus;
  points: number;
  /** Seats of the other players who gave the same answer. */
  sharedWith: number[];
  /** Rejected because the player already gave it for an earlier category. */
  repeated?: true;
}

export interface MatchSummary {
  id: string;
  mode: MatchMode;
  /** Seats: 2 for 1v1, 4 for a group. */
  size: number;
  status: MatchStatus;
  createdAt: string;
  /** When the match stops taking players and begins. Null once it has: rounds can be started from then on. */
  joinsCloseAt: string | null;
  openSeats: number;
  /** Null until the caller has started their round, or the match is over. */
  letter: string | null;
  me: {
    seat: number;
    state: SeatState;
    /** When the caller must have started by. Null once they have, or the match is over. */
    startBy: string | null;
    /** When the caller's answers must be in. Only while they are playing. */
    answersDueAt: string | null;
    score: number | null;
    rank: number | null;
  };
  /** In seat order. */
  players: { seat: number; name: string; me: boolean; state: SeatState; score: number | null; rank: number | null }[];
  /** Only for a finished match, and only where the route says so. */
  results?: {
    categories: Category[];
    /** In seat order. */
    players: { seat: number; name: string; me: boolean; score: number; rank: number; forfeit: boolean; answers: MatchResultAnswer[] }[];
    /** Seats ranked first. More than one when the top score is shared. */
    winners: number[];
  };
}

export function createMatchHandlers(options: MatchOptions) {
  const now = options.now ?? Date.now;
  const { store, bank } = options;

  const signedIn = async (request: Request): Promise<string | Response> => {
    try {
      return (await options.authenticate(request)) ?? fail(401, 'unauthorized', 'Sign in first.');
    } catch {
      return fail(502, 'upstream_error', 'Could not check your session.');
    }
  };

  const readBody = async (request: Request): Promise<Record<string, unknown> | Response> => {
    try {
      const text = await request.text();
      if (text.length > MAX_MATCH_BYTES) return fail(413, 'payload_too_large', 'That is too much to send.');
      const body = JSON.parse(text) as unknown;
      if (typeof body !== 'object' || body === null || Array.isArray(body)) return fail(400, 'bad_request', 'Send a JSON object.');
      return body as Record<string, unknown>;
    } catch {
      return fail(400, 'bad_request', 'Send JSON.');
    }
  };

  /** Cancels or finishes a match when it is due, and returns it as it is afterwards. */
  const settle = async (db: MatchStore, match: MatchRow): Promise<MatchRow> => {
    const time = now();
    const action = dueAction(match, time);
    if (action === 'none') return match;
    if (action === 'cancel') {
      await db.close(match.id, 'cancelled', []);
      return { ...match, status: 'cancelled', finishedAt: iso(time) };
    }
    const { ranks } = scoreMatchRow(match, matchRound(match, bank));
    const rows = ranks.map((r) => ({ userId: r.playerId, score: r.score, rank: r.rank }));
    await db.close(match.id, 'finished', rows);
    const scored = new Map(rows.map((r) => [r.userId, r]));
    return {
      ...match,
      status: 'finished',
      finishedAt: iso(time),
      players: match.players.map((p) => ({ ...p, score: scored.get(p.userId)?.score ?? 0, rank: scored.get(p.userId)?.rank ?? null })),
    };
  };

  /**
   * Tells the other players, once each, that the match has begun and that it
   * has finished. The caller is in the app looking at it, so they are left out.
   * Nothing runs on a schedule, so this happens when a player's request finds
   * the match in its new state. A failure here never fails the request.
   */
  const announce = async (db: MatchStore, match: MatchRow, callerId: string): Promise<void> => {
    const { notify } = options;
    if (!notify || match.status === 'cancelled') return;
    try {
      const time = now();
      const others = match.players.filter((p) => p.userId !== callerId);
      const data = { url: `/match?id=${match.id}` };
      if (match.status === 'finished') {
        if (match.finishedNoticeAt || !(await db.claimNotice(match.id, 'finished'))) return;
        await notify(others.map((p) => p.userId), { title: 'Results are in', body: 'Your Same-Same match has finished. See who won.', data });
      } else if (match.players.length >= 2 && closedToJoining(match, time)) {
        if (match.begunNoticeAt || !(await db.claimNotice(match.id, 'begun'))) return;
        // Only those who have not started yet: the rest know.
        const waiting = others.filter((p) => seatState(p, time) === 'waiting');
        await notify(waiting.map((p) => p.userId), { title: 'Your match has begun', body: 'Your Same-Same match has its players. Play your round.', data });
      }
    } catch {
      // The players see it when they next open the app.
    }
  };

  /** A match the caller plays in, settled. A Response when there is none. */
  const myMatch = async (db: MatchStore, userId: string, matchId: unknown): Promise<MatchRow | Response> => {
    if (typeof matchId !== 'string' || !UUID.test(matchId)) return fail(400, 'bad_request', 'Send the match id.');
    const match = await db.get(matchId);
    // Someone else's match is answered like one that does not exist.
    if (!match || !match.players.some((p) => p.userId === userId)) return fail(404, 'not_found', 'That match was not found.');
    const settled = await settle(db, match);
    await announce(db, settled, userId);
    return settled;
  };

  const summarize = (match: MatchRow, userId: string, names: Record<string, string>, withResults: boolean): MatchSummary => {
    const time = now();
    const over = match.status === 'finished' || match.status === 'cancelled';
    const players = bySeat(match.players);
    const mine = players.find((p) => p.userId === userId) as MatchPlayerRow;
    const myState = seatState(mine, time);
    const nameOf = (p: MatchPlayerRow) => names[p.userId] ?? 'Player';

    const summary: MatchSummary = {
      id: match.id,
      mode: matchModeFor(match.size),
      size: match.size,
      status: match.status,
      createdAt: match.createdAt,
      joinsCloseAt: closedToJoining(match, time) ? null : iso(Date.parse(match.createdAt) + FILL_WINDOW_MS),
      openSeats: closedToJoining(match, time) ? 0 : Math.max(0, match.size - players.length),
      letter: over || mine.startedAt ? match.letter : null,
      me: {
        seat: mine.seat,
        state: myState,
        startBy: !over && myState === 'waiting' ? iso(Date.parse(mine.joinedAt) + PLAY_WINDOW_MS) : null,
        answersDueAt: !over && myState === 'playing' && mine.startedAt ? iso(Date.parse(mine.startedAt) + ROUND_WINDOW_MS) : null,
        score: mine.score,
        rank: mine.rank,
      },
      players: players.map((p) => ({ seat: p.seat, name: nameOf(p), me: p.userId === userId, state: seatState(p, time), score: p.score, rank: p.rank })),
    };

    if (withResults && match.status === 'finished') {
      const round = matchRound(match, bank);
      const { results, ranks } = scoreMatchRow(match, round);
      const seatOf = new Map(players.map((p) => [p.userId, p.seat]));
      const rankOf = new Map(ranks.map((r) => [r.playerId, r.rank]));
      summary.results = {
        categories: round.categories,
        players: players.map((p, i) => ({
          seat: p.seat,
          name: nameOf(p),
          me: p.userId === userId,
          // The stored score and rank are the match's result; they are recomputed only if they were never stored.
          score: p.score ?? results[i].score,
          rank: p.rank ?? rankOf.get(p.userId) ?? players.length,
          forfeit: p.answers === null,
          answers: results[i].answers.map((a) => ({
            categoryId: a.categoryId,
            text: a.text,
            status: a.status,
            points: a.points,
            sharedWith: a.sharedWith.flatMap((id) => seatOf.get(id) ?? []),
            ...(a.repeated ? { repeated: true as const } : {}),
          })),
        })),
        winners: players.filter((p) => (p.rank ?? rankOf.get(p.userId)) === 1).map((p) => p.seat),
      };
    }
    return summary;
  };

  const namesFor = (db: MatchStore, matches: readonly MatchRow[]) => db.displayNames([...new Set(matches.flatMap((m) => m.players.map((p) => p.userId)))]);

  return {
    async find(request: Request): Promise<Response> {
      if (request.method !== 'POST') return fail(405, 'method_not_allowed', 'Use POST.');
      if (!store) return fail(500, 'not_configured', 'Multiplayer is not set up on this server.');
      const userId = await signedIn(request);
      if (typeof userId !== 'string') return userId;
      const body = await readBody(request);
      if (body instanceof Response) return body;
      const { mode } = body;
      if (!isMatchMode(mode)) return fail(400, 'bad_request', 'mode must be "1v1" or "group".');
      const seats = MATCH_MODE_SEATS[mode];

      try {
        const time = now();
        const mine = await store.listForUser(userId, MATCH_LIST_SIZE);
        const active = mine.filter((m) => dueAction(m, time) === 'none' && (m.status === 'open' || m.status === 'full'));
        // A match they are already waiting in does not count against the limit: find returns it again.
        const waitingHere = active.some((m) => m.size === seats && !closedToJoining(m, time));
        if (!waitingHere && active.length >= MAX_ACTIVE_MATCHES) {
          return fail(409, 'too_many_matches', `You can have ${MAX_ACTIVE_MATCHES} matches going at once. Finish one first.`);
        }

        const fresh = createRound({ ...DEFAULT_ROUND_CONFIG, timerSeconds: MATCH_TIMER_SECONDS }, bank, options.rng);
        const matchId = await store.joinOrCreate(userId, seats, { letter: fresh.letter, categoryIds: fresh.categories.map((c) => c.id) }, iso(time - FILL_WINDOW_MS));
        const match = await store.get(matchId);
        if (!match || !match.players.some((p) => p.userId === userId)) return fail(502, 'upstream_error', 'The match could not be opened. Try again.');
        // Taking the last seat begins the match for those already waiting in it.
        await announce(store, match, userId);
        return reply(200, { match: summarize(match, userId, await namesFor(store, [match]), false) });
      } catch {
        return fail(502, 'upstream_error', 'The match could not be opened. Try again.');
      }
    },

    async list(request: Request): Promise<Response> {
      if (request.method !== 'GET') return fail(405, 'method_not_allowed', 'Use GET.');
      if (!store) return fail(500, 'not_configured', 'Multiplayer is not set up on this server.');
      const userId = await signedIn(request);
      if (typeof userId !== 'string') return userId;

      try {
        const rows = await store.listForUser(userId, MATCH_LIST_SIZE);
        const matches: MatchRow[] = [];
        for (const row of rows) {
          const settled = await settle(store, row);
          await announce(store, settled, userId);
          matches.push(settled);
        }
        const names = await namesFor(store, matches);
        return reply(200, { matches: matches.map((m) => summarize(m, userId, names, false)) });
      } catch {
        return fail(502, 'upstream_error', 'Your matches could not be loaded. Try again.');
      }
    },

    async detail(request: Request): Promise<Response> {
      if (request.method !== 'GET') return fail(405, 'method_not_allowed', 'Use GET.');
      if (!store) return fail(500, 'not_configured', 'Multiplayer is not set up on this server.');
      const userId = await signedIn(request);
      if (typeof userId !== 'string') return userId;

      try {
        const match = await myMatch(store, userId, new URL(request.url).searchParams.get('id'));
        if (match instanceof Response) return match;
        return reply(200, { match: summarize(match, userId, await namesFor(store, [match]), true) });
      } catch {
        return fail(502, 'upstream_error', 'The match could not be loaded. Try again.');
      }
    },

    async start(request: Request): Promise<Response> {
      if (request.method !== 'POST') return fail(405, 'method_not_allowed', 'Use POST.');
      if (!store) return fail(500, 'not_configured', 'Multiplayer is not set up on this server.');
      const userId = await signedIn(request);
      if (typeof userId !== 'string') return userId;
      const body = await readBody(request);
      if (body instanceof Response) return body;

      try {
        let match = await myMatch(store, userId, body.matchId);
        if (match instanceof Response) return match;
        if (match.status === 'finished' || match.status === 'cancelled') return fail(409, 'match_over', 'That match is over.');
        const time = now();
        let mine = match.players.find((p) => p.userId === userId) as MatchPlayerRow;
        const state = seatState(mine, time);
        if (state === 'done') return fail(409, 'already_played', 'You have already played this match.');
        if (state === 'forfeit') return fail(409, 'too_late', 'Your time to play this match has run out.');
        // Nobody plays while seats can still fill: a match that ends up with one player is cancelled.
        if (!closedToJoining(match, time)) return fail(409, 'still_filling', 'Still waiting for players.');
        if (state === 'waiting') {
          await store.markStarted(match.id, userId, iso(time));
          mine = { ...mine, startedAt: iso(time) };
          match = { ...match, players: match.players.map((p) => (p.userId === userId ? mine : p)) };
        }
        // Starting again while playing returns the same round and the same deadline: the clock does not restart.
        const round = matchRound(match, bank);
        return reply(200, {
          match: summarize(match, userId, await namesFor(store, [match]), false),
          round: { letter: round.letter, categories: round.categories, timerSeconds: round.timerSeconds },
          startedAt: mine.startedAt,
          // What is left of the round's clock, by the server's own clock, so a phone with the wrong time is not short-changed.
          secondsLeft: Math.max(0, round.timerSeconds - Math.floor((time - Date.parse(mine.startedAt as string)) / 1000)),
          answersDueAt: iso(Date.parse(mine.startedAt as string) + ROUND_WINDOW_MS),
        });
      } catch {
        return fail(502, 'upstream_error', 'The round could not be started. Try again.');
      }
    },

    async submit(request: Request): Promise<Response> {
      if (request.method !== 'POST') return fail(405, 'method_not_allowed', 'Use POST.');
      if (!store) return fail(500, 'not_configured', 'Multiplayer is not set up on this server.');
      const userId = await signedIn(request);
      if (typeof userId !== 'string') return userId;
      const body = await readBody(request);
      if (body instanceof Response) return body;

      try {
        const match = await myMatch(store, userId, body.matchId);
        if (match instanceof Response) return match;
        if (match.status === 'finished' || match.status === 'cancelled') return fail(409, 'match_over', 'That match is over.');
        const time = now();
        const state = seatState(match.players.find((p) => p.userId === userId) as MatchPlayerRow, time);
        if (state === 'done') return fail(409, 'already_played', 'You have already played this match.');
        if (state === 'waiting') return fail(409, 'not_started', 'Start the round first.');
        if (state === 'forfeit') return fail(409, 'too_late', 'Your time to play this match has run out.');

        // The round is worked out here; anything the app says about it is ignored.
        const answers = sanitizeMatchAnswers(matchRound(match, bank), body.answers);
        if (!answers) return fail(400, 'bad_request', 'The answers could not be read.');
        if ((await store.saveAnswers(match.id, userId, answers, iso(time))) === 'exists') {
          return fail(409, 'already_played', 'You have already played this match.');
        }

        const saved: MatchRow = {
          ...match,
          players: match.players.map((p) => (p.userId === userId ? { ...p, answers, submittedAt: iso(time) } : p)),
        };
        // The answers are saved by now. If scoring the match fails here, the next read settles it.
        let after = saved;
        try {
          after = await settle(store, saved);
          await announce(store, after, userId);
        } catch {
          // Left for the next read.
        }
        return reply(200, { match: summarize(after, userId, await namesFor(store, [after]), true) });
      } catch {
        return fail(502, 'upstream_error', 'Your answers could not be saved. Try again.');
      }
    },
  };
}
