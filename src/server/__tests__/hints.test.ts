/** @jest-environment node */
import { CATEGORY_BANK } from '@/data/categoryBank';
import { dailyRound, type HintAnswers } from '@/game';

import { createHintHandlers, type HintStore } from '../hints';

// These tests are about other rules, and their answers are made-up words. The word check has its own tests (words.test.ts).
jest.mock('@/game/words', () => ({ ...jest.requireActual('@/game/words'), isMadeOfKnownWords: () => true }));

const DAY = '2026-12-23';
const NOON = Date.parse(`${DAY}T12:00:00Z`);
const daily = dailyRound(DAY, CATEGORY_BANK);
/** A letter that is not the day's letter. */
const OTHER = daily.letter === 'B' ? 'C' : 'B';
const inDaily = daily.categories[0].id;
const notInDaily = CATEGORY_BANK.find((c) => !daily.categories.some((d) => d.id === c.id))!.id;

const ANSWERS: HintAnswers = {
  [inDaily]: { [daily.letter]: `${daily.letter}answer`, [OTHER]: `${OTHER}answer`, Q: null },
  [notInDaily]: { [daily.letter]: `${daily.letter}other`, [OTHER]: `${OTHER}other`, X: 'Wrong letter' },
};

function setup(balances: Record<string, number> = { ann: 2 }, played: string[] = [], time = NOON) {
  const store: HintStore & { balances: Record<string, number> } = {
    balances: { ...balances },
    spend: async (userId) => {
      const left = store.balances[userId] ?? 0;
      if (left <= 0) return null;
      store.balances[userId] = left - 1;
      return left - 1;
    },
    hasDailyEntry: async (userId) => played.includes(userId),
  };
  const handlers = createHintHandlers({
    store,
    // In these tests the bearer token is the user id.
    authenticate: async (request) => request.headers.get('authorization')?.replace('Bearer ', '') || null,
    bank: CATEGORY_BANK,
    answers: ANSWERS,
    now: () => time,
  });
  return { store, handlers };
}

const spend = (user: string | null, body: unknown) =>
  new Request('https://app.example/api/hints/spend', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(user ? { Authorization: `Bearer ${user}` } : {}) },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

describe('hint spend', () => {
  it('returns the answer and takes one hint', async () => {
    const { handlers, store } = setup();
    const response = await handlers.spend(spend('ann', { categoryId: notInDaily, letter: OTHER.toLowerCase() }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ answer: `${OTHER}other`, balance: 1 });
    expect(store.balances.ann).toBe(1);
  });

  it('spends nothing when the hint is an answer the player already gave', async () => {
    const { handlers, store } = setup();
    const ask = (used: unknown) => handlers.spend(spend('ann', { categoryId: notInDaily, letter: OTHER, used }));
    const refused = await ask(['Something', `the ${OTHER}OTHER!`]);
    expect(refused.status).toBe(409);
    expect((await refused.json()).error.code).toBe('hint_already_used');
    expect(store.balances.ann).toBe(2);
    expect((await ask('not a list')).status).toBe(200);
    expect((await ask(['Something', 5])).status).toBe(200);
  });

  it('refuses when the player has no hints, and the balance stays at zero', async () => {
    const { handlers, store } = setup({ ann: 0 });
    const response = await handlers.spend(spend('ann', { categoryId: notInDaily, letter: OTHER }));
    expect(response.status).toBe(409);
    expect((await response.json()).error.code).toBe('no_hints');
    expect(store.balances.ann).toBe(0);
  });

  it('spends nothing when the list has no answer', async () => {
    const { handlers, store } = setup();
    for (const [categoryId, letter] of [[inDaily, 'Q'], [notInDaily, 'Z'], [notInDaily, 'X']]) {
      const response = await handlers.spend(spend('ann', { categoryId, letter }));
      expect(response.status).toBe(404);
      expect((await response.json()).error.code).toBe('no_hint');
    }
    expect(store.balances.ann).toBe(2);
  });

  it('refuses a hint for today\'s Daily Letter before the player has played it', async () => {
    const { handlers, store } = setup();
    const response = await handlers.spend(spend('ann', { categoryId: inDaily, letter: daily.letter }));
    expect(response.status).toBe(409);
    expect((await response.json()).error.code).toBe('daily_in_play');
    expect(store.balances.ann).toBe(2);
  });

  it('refuses a hint for a multiplayer round the player is in the middle of', async () => {
    const { handlers, store } = setup();
    const asked: unknown[][] = [];
    store.hasMatchRoundInPlay = async (...args) => {
      asked.push(args);
      return args[1] === OTHER && args[2] === notInDaily;
    };
    const refused = await handlers.spend(spend('ann', { categoryId: notInDaily, letter: OTHER }));
    expect(refused.status).toBe(409);
    expect((await refused.json()).error.code).toBe('match_in_play');
    expect(store.balances.ann).toBe(2);
    // Only rounds started recently enough to still be open count.
    expect(asked[0]).toEqual(['ann', OTHER, notInDaily, new Date(NOON - 15 * 60 * 1000).toISOString()]);

    const allowed = await handlers.spend(spend('ann', { categoryId: notInDaily, letter: daily.letter }));
    expect(allowed.status).toBe(200);
    expect(store.balances.ann).toBe(1);
  });

  it('allows it once the player has played today', async () => {
    const { handlers } = setup({ ann: 2 }, ['ann']);
    const response = await handlers.spend(spend('ann', { categoryId: inDaily, letter: daily.letter }));
    expect(response.status).toBe(200);
    expect((await response.json()).answer).toBe(`${daily.letter}answer`);
  });

  it('allows a daily category with another letter, and the daily letter with another category', async () => {
    const { handlers } = setup({ ann: 2 });
    expect((await handlers.spend(spend('ann', { categoryId: inDaily, letter: OTHER }))).status).toBe(200);
    expect((await handlers.spend(spend('ann', { categoryId: notInDaily, letter: daily.letter }))).status).toBe(200);
  });

  it('also guards yesterday\'s letter during the submit grace period', async () => {
    const justAfterMidnight = Date.parse('2026-12-24T00:05:00Z');
    const { handlers } = setup({ ann: 2 }, [], justAfterMidnight);
    const response = await handlers.spend(spend('ann', { categoryId: inDaily, letter: daily.letter }));
    // Unless the same pair is also in the next day's round, this is yesterday's guard.
    expect(response.status).toBe(409);
  });

  it('requires sign-in', async () => {
    const { handlers, store } = setup();
    expect((await handlers.spend(spend(null, { categoryId: notInDaily, letter: OTHER }))).status).toBe(401);
    expect(store.balances.ann).toBe(2);
  });

  it('rejects unknown categories, bad letters and bad bodies', async () => {
    const { handlers, store } = setup();
    for (const body of [{ categoryId: 'no-such-category', letter: 'B' }, { categoryId: notInDaily, letter: 'BB' }, { categoryId: notInDaily }, { letter: 'B' }, 'not json', '[]', 'null']) {
      expect((await handlers.spend(spend('ann', body))).status).toBe(400);
    }
    expect(store.balances.ann).toBe(2);
  });

  it('answers 500 without a database and 405 for other methods', async () => {
    const none = createHintHandlers({ store: null, authenticate: async () => 'ann', bank: CATEGORY_BANK, answers: ANSWERS });
    expect((await none.spend(spend('ann', { categoryId: notInDaily, letter: OTHER }))).status).toBe(500);
    const { handlers } = setup();
    expect((await handlers.spend(new Request('https://app.example/api/hints/spend'))).status).toBe(405);
  });

  it('answers 502 when the database fails', async () => {
    const { handlers, store } = setup();
    store.spend = async () => {
      throw new Error('down');
    };
    expect((await handlers.spend(spend('ann', { categoryId: notInDaily, letter: OTHER }))).status).toBe(502);
  });
});
