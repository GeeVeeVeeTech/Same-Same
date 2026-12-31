/** @jest-environment node */
import { CATEGORY_BANK } from '@/data/categoryBank';
import { dailyRound, type StoredDailyAnswer } from '@/game';

import { CRON_SECRET_HEADER, createDailyHandlers, openDates, recomputeDay, type DailyRow, type DailyStore } from '../daily';

// These tests are about other rules, and their answers are made-up words. The word check has its own tests (words.test.ts).
jest.mock('@/game/words', () => ({ ...jest.requireActual('@/game/words'), isMadeOfKnownWords: () => true }));

const SECRET = 'cron-secret-for-tests';
const DAY = '2026-12-23';
const NOON = Date.parse(`${DAY}T12:00:00Z`);

/** An in-memory DailyStore. */
function memoryStore() {
  const days = new Map<string, DailyRow[]>();
  let clock = 0;
  const store: DailyStore & { days: typeof days; finalsApplied: number } = {
    days,
    finalsApplied: 0,
    listDay: async (date) => (days.get(date) ?? []).map((r) => ({ ...r })),
    insert: async (date, row) => {
      const rows = days.get(date) ?? [];
      if (rows.some((r) => r.userId === row.userId)) return 'exists';
      rows.push({ ...row, createdAt: new Date(Date.parse(`${date}T08:00:00Z`) + clock++ * 1000).toISOString(), finalScore: null, rank: null });
      days.set(date, rows);
      return 'ok';
    },
    applyFinals: async (date, finals) => {
      store.finalsApplied += 1;
      for (const row of days.get(date) ?? []) {
        const final = finals.find((f) => f.userId === row.userId);
        if (final) Object.assign(row, { finalScore: final.finalScore, rank: final.rank, streakMax: final.streakMax });
      }
    },
    displayNames: async (ids) => Object.fromEntries(ids.map((id) => [id, `Name of ${id}`])),
  };
  return store;
}

function setup(time = NOON) {
  const store = memoryStore();
  const clock = { now: time };
  const handlers = createDailyHandlers({
    store,
    // In these tests the bearer token is the user id.
    authenticate: async (request) => request.headers.get('authorization')?.replace('Bearer ', '') || null,
    bank: CATEGORY_BANK,
    cronSecret: SECRET,
    now: () => clock.now,
  });
  return { store, clock, handlers };
}

const round = dailyRound(DAY, CATEGORY_BANK);
const L = round.letter.toLowerCase();
/** Answers for the first `words.length` categories of the day, each starting with the day's letter. */
const sheet = (...words: string[]) => words.map((word, i) => ({ categoryId: round.categories[i].id, text: word ? `${L}${word}` : '', method: 'typed', firstTry: false }));

const submit = (user: string | null, answers: unknown, date: string = DAY, extra: Record<string, unknown> = {}) =>
  new Request('https://app.example/api/daily/submit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(user ? { Authorization: `Bearer ${user}` } : {}) },
    body: JSON.stringify({ date, answers, ...extra }),
  });
const board = (user: string | null, day = 'today') =>
  new Request(`https://app.example/api/daily/leaderboard?day=${day}`, { headers: user ? { Authorization: `Bearer ${user}` } : {} });
const finalize = (secret: string | null, body: unknown = {}) =>
  new Request('https://app.example/api/daily/finalize', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(secret ? { [CRON_SECRET_HEADER]: secret } : {}) },
    body: JSON.stringify(body),
  });

describe('daily submit', () => {
  it('scores on the server and ignores any score the app sends', async () => {
    const { handlers, store } = setup();
    const response = await handlers.submit(submit('ann', sheet('one', 'two', ''), DAY, { score: 9999, provisional_score: 9999, rank: 1 }));
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toMatchObject({ date: DAY, final: false, score: 2, streakMax: 0, rank: 1, players: 1 });
    expect(body.answers.map((a: { points: number }) => a.points)).toEqual([1, 1, 0]);
    expect(store.days.get(DAY)?.[0]).toMatchObject({ userId: 'ann', provisionalScore: 2, finalScore: null, rank: null });
  });

  it('decides acceptance from the day\'s letter, not from the app', async () => {
    const { handlers } = setup();
    const wrong = round.letter === 'A' ? 'banana' : 'apple';
    const response = await handlers.submit(
      submit('ann', [{ categoryId: round.categories[0].id, text: wrong, method: 'sign', firstTry: true, accepted: true }]),
    );
    expect((await response.json()).score).toBe(0);
  });

  it('scores the same answer once, however many categories it is given for', async () => {
    const { handlers } = setup();
    const body = await (await handlers.submit(submit('ann', sheet('one', 'one', 'two', 'ONE')))).json();
    expect(body.score).toBe(2);
    expect(body.answers.map((a: { accepted: boolean }) => a.accepted)).toEqual([true, false, true, false]);
  });

  it('allows one scored entry per player per day', async () => {
    const { handlers, store } = setup();
    expect((await handlers.submit(submit('ann', sheet('one')))).status).toBe(200);
    const again = await handlers.submit(submit('ann', sheet('one', 'two', 'three')));
    expect(again.status).toBe(409);
    expect((await again.json()).error.code).toBe('already_played');
    expect(store.days.get(DAY)).toHaveLength(1);
    expect(store.days.get(DAY)?.[0].provisionalScore).toBe(1);
  });

  it('answers 409 when two submits race and the database refuses the second', async () => {
    const { handlers, store } = setup();
    store.insert = async () => 'exists';
    expect((await handlers.submit(submit('ann', sheet('one')))).status).toBe(409);
  });

  it('grants a hint for a scored play, and only for a scored play', async () => {
    const { handlers, store } = setup();
    const granted: [string, number][] = [];
    store.grantHints = async (userId, amount) => void granted.push([userId, amount]);
    const first = await handlers.submit(submit('ann', sheet('one')));
    expect((await first.json()).hintsEarned).toBe(1);
    expect((await handlers.submit(submit('ann', sheet('one')))).status).toBe(409);
    expect(granted).toEqual([['ann', 1]]);
  });

  it('keeps the score when the hint cannot be granted', async () => {
    const { handlers, store } = setup();
    store.grantHints = async () => {
      throw new Error('database down');
    };
    const response = await handlers.submit(submit('ann', sheet('one')));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ score: 1, hintsEarned: 0 });
    expect(store.days.get(DAY)).toHaveLength(1);
  });

  it('multiplies points along a sign streak, in the order the answers were given', async () => {
    const { handlers } = setup();
    const signed = round.categories.slice(0, 5).map((c, i) => ({ categoryId: c.id, text: `${L}word${i}`, method: 'sign', firstTry: true }));
    const body = await (await handlers.submit(submit('ann', signed))).json();
    expect(body.streakMax).toBe(5);
    // Alone on the day every answer has rarity 1: 1, 1, 1.5, 1.5, 2.
    expect(body.answers.slice(0, 5).map((a: { points: number }) => a.points)).toEqual([1, 1, 1.5, 1.5, 2]);
    expect(body.score).toBe(7);
  });

  it('requires sign-in', async () => {
    const { handlers, store } = setup();
    expect((await handlers.submit(submit(null, sheet('one')))).status).toBe(401);
    expect(store.days.size).toBe(0);
  });

  it('takes today only, plus yesterday for ten minutes after midnight UTC', async () => {
    expect(openDates(NOON)).toEqual([DAY]);
    expect(openDates(Date.parse('2026-12-24T00:09:59Z'))).toEqual(['2026-12-24', DAY]);
    expect(openDates(Date.parse('2026-12-24T00:10:00Z'))).toEqual(['2026-12-24']);

    const { handlers, clock } = setup();
    expect((await handlers.submit(submit('ann', sheet('one'), '2026-12-22'))).status).toBe(409);
    expect((await handlers.submit(submit('ann', sheet('one'), '2026-12-24'))).status).toBe(409);
    clock.now = Date.parse('2026-12-24T00:05:00Z');
    expect((await handlers.submit(submit('ann', sheet('one'), DAY))).status).toBe(200);
    clock.now = Date.parse('2026-12-24T00:10:00Z');
    expect((await handlers.submit(submit('bob', sheet('one'), DAY))).status).toBe(409);
  });

  it('refuses a day that has already been finalized', async () => {
    const { handlers, store, clock } = setup();
    await handlers.submit(submit('ann', sheet('one')));
    store.days.get(DAY)![0].finalScore = 1;
    clock.now = Date.parse('2026-12-24T00:05:00Z');
    const late = await handlers.submit(submit('bob', sheet('one'), DAY));
    expect((await late.json()).error.code).toBe('day_closed');
  });

  it('refuses bad input without saving anything', async () => {
    const { handlers, store } = setup();
    expect((await handlers.submit(submit('ann', 'bear'))).status).toBe(400);
    expect((await handlers.submit(submit('ann', sheet('one'), 'today'))).status).toBe(400);
    const huge = submit('ann', sheet('x'.repeat(30_000)));
    expect((await handlers.submit(huge)).status).toBe(413);
    expect((await handlers.submit(new Request('https://app.example/api/daily/submit', { method: 'GET' }))).status).toBe(405);
    expect(store.days.size).toBe(0);
  });

  it('answers 500 with no database, and 502 when the database fails', async () => {
    const none = createDailyHandlers({ store: null, authenticate: async () => 'ann', bank: CATEGORY_BANK, now: () => NOON });
    expect((await none.submit(submit('ann', sheet('one')))).status).toBe(500);
    const { handlers, store } = setup();
    store.listDay = async () => {
      throw new Error('down');
    };
    expect((await handlers.submit(submit('ann', sheet('one')))).status).toBe(502);
  });
});

describe('provisional score, then the day-end recompute', () => {
  /** Ten players. Ann answers first; the other nine all give the same answer as her for category 1 except Zed. */
  async function playDay() {
    const t = setup();
    const first = await (await t.handlers.submit(submit('ann', sheet('common', 'mine')))).json();
    for (let i = 0; i < 8; i++) await t.handlers.submit(submit(`p${i}`, sheet('common', `own${i}`)));
    await t.handlers.submit(submit('zed', sheet('rare', 'mine')));
    return { ...t, first };
  }

  it('stores the score as it stood at submit time', async () => {
    const { first, store } = await playDay();
    // Alone, every accepted answer is worth 1.
    expect(first.score).toBe(2);
    expect(store.days.get(DAY)?.find((r) => r.userId === 'ann')?.provisionalScore).toBe(2);
  });

  it('recomputes every score against the whole day and stores final_score and rank', async () => {
    const { handlers, store, clock } = await playDay();
    clock.now = Date.parse('2026-12-24T00:15:00Z');
    const response = await handlers.finalize(finalize(SECRET));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ date: DAY, players: 10, finalized: true });

    const rows = store.days.get(DAY)!;
    const by = (id: string) => rows.find((r) => r.userId === id)!;
    // Category 1: "common" from 9 of 10 (share 0.9 -> 1 point), "rare" from 1 of 10 (share 0.1 -> 3).
    // Category 2: "mine" from ann and zed, 2 of 10 (share 0.2 -> 2); each "ownN" from 1 of 10 (3).
    expect(by('ann')).toMatchObject({ provisionalScore: 2, finalScore: 3, rank: 10 });
    expect(by('zed')).toMatchObject({ finalScore: 5, rank: 1 });
    expect(by('p0')).toMatchObject({ finalScore: 4, rank: 2 });
    // Eight players tie on 4: they share rank 2, and the next rank is 10.
    expect(rows.filter((r) => r.rank === 2)).toHaveLength(8);
    expect(rows.map((r) => r.rank).sort((a, b) => a! - b!)).toEqual([1, 2, 2, 2, 2, 2, 2, 2, 2, 10]);
    expect(rows.every((r) => r.finalScore !== null)).toBe(true);
  });

  it('gives the same result when it runs again', async () => {
    const { handlers, store, clock } = await playDay();
    clock.now = Date.parse('2026-12-24T00:15:00Z');
    await handlers.finalize(finalize(SECRET));
    const once = JSON.stringify(store.days.get(DAY));
    await handlers.finalize(finalize(SECRET, { date: DAY }));
    expect(JSON.stringify(store.days.get(DAY))).toBe(once);
  });

  it('matches what the stored answers alone give', async () => {
    const { store } = await playDay();
    const { ranks } = recomputeDay(store.days.get(DAY)!);
    expect(ranks[0]).toEqual({ userId: 'zed', score: 5, rank: 1 });
    expect(ranks.at(-1)).toEqual({ userId: 'ann', score: 3, rank: 10 });
  });

  it('needs the secret, and refuses a day that is still open', async () => {
    const { handlers, store, clock } = await playDay();
    clock.now = Date.parse('2026-12-24T00:15:00Z');
    expect((await handlers.finalize(finalize(null))).status).toBe(401);
    expect((await handlers.finalize(finalize('wrong-secret'))).status).toBe(401);
    expect((await handlers.finalize(finalize(SECRET, { date: '2026-12-24' }))).status).toBe(409);
    expect((await handlers.finalize(finalize(SECRET, { date: '2026-12-25' }))).status).toBe(409);
    expect((await handlers.finalize(finalize(SECRET, { date: 'yesterday' }))).status).toBe(400);
    expect(store.finalsApplied).toBe(0);

    // During the grace period yesterday still takes entries, so it is not finalized yet.
    clock.now = Date.parse('2026-12-24T00:05:00Z');
    expect((await handlers.finalize(finalize(SECRET))).status).toBe(409);
  });

  it('answers 500 when the server has no secret configured', async () => {
    const handlers = createDailyHandlers({ store: memoryStore(), authenticate: async () => null, bank: CATEGORY_BANK, now: () => NOON });
    expect((await handlers.finalize(finalize(''))).status).toBe(500);
  });

  it('handles a day nobody played', async () => {
    const { handlers, store } = setup(Date.parse('2026-12-24T00:15:00Z'));
    expect(await (await handlers.finalize(finalize(SECRET))).json()).toEqual({ date: DAY, players: 0, finalized: true });
    expect(store.finalsApplied).toBe(0);
  });
});

describe('daily leaderboard', () => {
  it('shows today\'s provisional board, recomputed live, with my rank', async () => {
    const { handlers } = setup();
    await handlers.submit(submit('ann', sheet('common', 'mine')));
    await handlers.submit(submit('bob', sheet('common')));
    await handlers.submit(submit('cat', sheet('rare', 'other', 'third')));
    const body = await (await handlers.leaderboard(board('bob'))).json();
    expect(body).toMatchObject({ date: DAY, final: false, players: 3 });
    // c1: "common" 2 of 3 (share 0.67 -> 1), "rare" 1 of 3 (2). c2 and c3: each 1 of 3 (2).
    expect(body.top).toEqual([
      { rank: 1, name: 'Name of cat', score: 6, me: false },
      { rank: 2, name: 'Name of ann', score: 3, me: false },
      { rank: 3, name: 'Name of bob', score: 1, me: true },
    ]);
    expect(body.me).toMatchObject({ rank: 3, score: 1 });
  });

  it('lists the top 50 and still gives the rank of a player below them', async () => {
    const { handlers, store } = setup();
    const answers = (n: number): StoredDailyAnswer[] =>
      round.categories.slice(0, n).map((c) => ({ categoryId: c.id, text: `${L}x`, key: `${L}x`, accepted: true, method: 'typed', firstTry: false }));
    store.days.set(
      DAY,
      Array.from({ length: 60 }, (_, i) => ({
        userId: `u${String(i).padStart(2, '0')}`,
        createdAt: new Date(NOON - (60 - i) * 1000).toISOString(),
        // u00..u09 answer 10 categories, the rest fewer and fewer: u59 answers one.
        answers: answers(i < 10 ? 10 : i < 59 ? 5 : 1),
        provisionalScore: 0,
        finalScore: null,
        rank: null,
        streakMax: 0,
      })),
    );
    const body = await (await handlers.leaderboard(board('u59'))).json();
    expect(body.players).toBe(60);
    expect(body.top).toHaveLength(50);
    expect(body.top.some((row: { me: boolean }) => row.me)).toBe(false);
    expect(body.me).toMatchObject({ rank: 60, score: 1 });
  });

  it('says so when I have not played', async () => {
    const { handlers } = setup();
    await handlers.submit(submit('ann', sheet('one')));
    const body = await (await handlers.leaderboard(board('bob'))).json();
    expect(body.me).toBeNull();
    expect(body.top).toHaveLength(1);
  });

  it('shows yesterday as final, and finalizes it itself if the schedule has not', async () => {
    const { handlers, store, clock } = setup();
    await handlers.submit(submit('ann', sheet('common', 'mine')));
    await handlers.submit(submit('bob', sheet('common')));

    clock.now = Date.parse('2026-12-24T09:00:00Z');
    const body = await (await handlers.leaderboard(board('ann', 'yesterday'))).json();
    expect(body).toMatchObject({ date: DAY, final: true, players: 2 });
    expect(body.top.map((r: { score: number; rank: number }) => [r.rank, r.score])).toEqual([[1, 3], [2, 1]]);
    expect(store.finalsApplied).toBe(1);
    expect(store.days.get(DAY)?.map((r) => [r.userId, r.finalScore, r.rank])).toEqual([['ann', 3, 1], ['bob', 1, 2]]);

    // Already stored: it is not written again.
    await handlers.leaderboard(board('bob', 'yesterday'));
    expect(store.finalsApplied).toBe(1);
  });

  it('does not close yesterday while late entries are still allowed', async () => {
    const { handlers, store, clock } = setup();
    await handlers.submit(submit('ann', sheet('one')));
    clock.now = Date.parse('2026-12-24T00:05:00Z');
    const body = await (await handlers.leaderboard(board('ann', 'yesterday'))).json();
    expect(body.final).toBe(false);
    expect(store.finalsApplied).toBe(0);
  });

  it('requires sign-in and a known day', async () => {
    const { handlers } = setup();
    expect((await handlers.leaderboard(board(null))).status).toBe(401);
    expect((await handlers.leaderboard(board('ann', 'last-week'))).status).toBe(400);
  });
});
