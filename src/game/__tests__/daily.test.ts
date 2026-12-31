import { CATEGORY_BANK } from '@/data/categoryBank';

import {
  DAILY_CATEGORY_COUNT,
  DAILY_EXCLUDED_LETTERS,
  DAILY_TIMER_SECONDS,
  addDays,
  dailyRound,
  dailySeed,
  isDateString,
  utcDate,
} from '../daily';
import { rankDay, sanitizeDailyAnswers, scoreDay, type DailyEntry, type StoredDailyAnswer } from '../dailyScoring';
import { answerKey, rarityPoints } from '../rarity';
import { STREAK_TIERS, streakMultiplier, walkStreak } from '../streak';

describe('daily seed', () => {
  it('gives the same letter and categories for a date, every time', () => {
    const a = dailyRound('2026-12-23', CATEGORY_BANK);
    const b = dailyRound('2026-12-23', CATEGORY_BANK);
    expect(b).toEqual(a);
    expect(a.id).toBe('daily-2026-12-23');
    expect(a.timerSeconds).toBe(DAILY_TIMER_SECONDS);
    expect(a.categories).toHaveLength(DAILY_CATEGORY_COUNT);
    expect(new Set(a.categories.map((c) => c.id)).size).toBe(DAILY_CATEGORY_COUNT);
  });

  it('does not depend on the order of the bank file', () => {
    const reversed = [...CATEGORY_BANK].reverse();
    expect(dailyRound('2026-12-23', reversed)).toEqual(dailyRound('2026-12-23', CATEGORY_BANK));
  });

  it('is pinned: a change to the seed or the picking order shows up here', () => {
    expect(dailySeed('2026-12-23')).toBe(dailySeed('2026-12-23'));
    expect(dailySeed('2026-12-23')).not.toBe(dailySeed('2026-12-24'));
    expect(dailySeed('2026-01-01')).toBe(424144065);
  });

  it('changes from day to day and never uses a hard letter', () => {
    const rounds = Array.from({ length: 120 }, (_, i) => dailyRound(addDays('2026-01-01', i), CATEGORY_BANK));
    const letters = new Set(rounds.map((r) => r.letter));
    expect(letters.size).toBeGreaterThan(10);
    for (const hard of DAILY_EXCLUDED_LETTERS) expect(letters.has(hard)).toBe(false);
    expect(DAILY_EXCLUDED_LETTERS).toEqual(expect.arrayContaining(['Q', 'X', 'Z']));
    expect(new Set(rounds.map((r) => r.categories.map((c) => c.id).join())).size).toBe(rounds.length);
  });

  it('uses the UTC date', () => {
    expect(utcDate(Date.parse('2026-12-23T23:59:59Z'))).toBe('2026-12-23');
    expect(utcDate(Date.parse('2026-12-24T00:00:00Z'))).toBe('2026-12-24');
    // 8pm in New York on the 23rd is already the 24th in UTC.
    expect(utcDate(new Date('2026-12-23T20:00:00-05:00'))).toBe('2026-12-24');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('accepts only real dates', () => {
    expect(isDateString('2026-12-23')).toBe(true);
    for (const bad of ['2026-02-30', '2026-13-01', '26-12-23', '2026-12-23T00:00:00Z', '', null, 20261223]) {
      expect(isDateString(bad)).toBe(false);
    }
    expect(() => dailyRound('tomorrow', CATEGORY_BANK)).toThrow();
  });
});

describe('rarity formula', () => {
  it('is max(1, round(3 * (1 - share)))', () => {
    expect(rarityPoints(1)).toBe(1); // everyone gave it: round(0) = 0, raised to 1
    expect(rarityPoints(0.9)).toBe(1); // round(0.3) = 0, raised to 1
    expect(rarityPoints(0.8)).toBe(1); // round(0.6)
    expect(rarityPoints(0.5)).toBe(2); // round(1.5)
    expect(rarityPoints(1 / 3)).toBe(2); // round(2)
    expect(rarityPoints(0.2)).toBe(2); // round(2.4)
    expect(rarityPoints(0.1)).toBe(3); // round(2.7)
    expect(rarityPoints(0.01)).toBe(3);
  });

  it('never goes under 1 or over 3', () => {
    for (const share of [-1, 0, 0.5, 1, 2, Number.NaN]) {
      expect(rarityPoints(share)).toBeGreaterThanOrEqual(1);
      expect(rarityPoints(share)).toBeLessThanOrEqual(3);
    }
  });

  it('compares answers without case, accents, punctuation or extra spaces', () => {
    expect(answerKey('Ice-cream')).toBe('ice cream');
    expect(answerKey('  ICE   CREAM! ')).toBe('ice cream');
    expect(answerKey('The Hobbit')).toBe('hobbit');
    expect(answerKey('Theater')).toBe('theater');
    expect(answerKey('Café')).toBe('cafe');
    expect(answerKey("farmer's market")).toBe('farmer s market');
    expect(answerKey('...')).toBe('');
  });
});

describe('streak multiplier', () => {
  it('is 1x, then 1.5x at 3 in a row, then 2x at 5', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 12].map(streakMultiplier)).toEqual([1, 1, 1, 1.5, 1.5, 2, 2, 2]);
    expect(STREAK_TIERS).toEqual([{ at: 5, multiplier: 2 }, { at: 3, multiplier: 1.5 }]);
  });

  it('counts answers in a row and starts again after a break', () => {
    const { steps, max } = walkStreak([true, true, true, false, true, true, true, true, true]);
    expect(steps.map((s) => s.streak)).toEqual([1, 2, 3, 0, 1, 2, 3, 4, 5]);
    expect(steps.map((s) => s.multiplier)).toEqual([1, 1, 1.5, 1, 1, 1, 1.5, 1.5, 2]);
    expect(max).toBe(5);
    expect(walkStreak([])).toEqual({ steps: [], max: 0 });
  });
});

const round = { id: 'daily-x', letter: 'B', timerSeconds: 180, categories: ['c1', 'c2', 'c3', 'c4', 'c5'].map((id) => ({ id, text: id })) };

const answer = (categoryId: string, text: string, patch: Partial<StoredDailyAnswer> = {}): StoredDailyAnswer => ({
  categoryId,
  text,
  key: answerKey(text),
  accepted: true,
  method: 'typed',
  firstTry: false,
  ...patch,
});
const entry = (userId: string, answers: StoredDailyAnswer[], createdAt = `2026-12-23T10:00:0${userId.length}Z`): DailyEntry => ({ userId, createdAt, answers });

describe('reading submitted answers', () => {
  it('decides acceptance itself and ignores anything else the app sends', () => {
    const stored = sanitizeDailyAnswers(round, [
      { categoryId: 'c1', text: '  Bear ', method: 'sign', firstTry: true, accepted: false, points: 99 },
      { categoryId: 'c2', text: 'cat', method: 'typed', firstTry: true, accepted: true },
      { categoryId: 'c3', text: '', method: 'sign', firstTry: true },
    ]);
    expect(stored).toEqual([
      { categoryId: 'c1', text: 'Bear', key: 'bear', accepted: true, method: 'sign', firstTry: true },
      { categoryId: 'c2', text: 'cat', key: '', accepted: false, method: 'typed', firstTry: false },
      { categoryId: 'c3', text: '', key: '', accepted: false, method: 'sign', firstTry: false },
    ]);
  });

  it('never counts a typed answer as a first-try sign', () => {
    expect(sanitizeDailyAnswers(round, [{ categoryId: 'c1', text: 'bear', method: 'typed', firstTry: true }])?.[0].firstTry).toBe(false);
    expect(sanitizeDailyAnswers(round, [{ categoryId: 'c1', text: 'bear', method: 'voice', firstTry: true }])?.[0]).toMatchObject({ method: 'typed', firstTry: false });
  });

  it('drops unknown and repeated categories, and caps the length', () => {
    const stored = sanitizeDailyAnswers(round, [
      { categoryId: 'nope', text: 'bear', method: 'typed' },
      { categoryId: 'c1', text: 'bear', method: 'typed' },
      { categoryId: 'c1', text: 'bison', method: 'typed' },
      { categoryId: 'c2', text: `b${'x'.repeat(200)}`, method: 'typed' },
    ]);
    expect(stored?.map((a) => a.categoryId)).toEqual(['c1', 'c2']);
    expect(stored?.[0].text).toBe('bear');
    expect(stored?.[1].text).toHaveLength(60);
  });

  it('refuses anything that is not a list of answers', () => {
    expect(sanitizeDailyAnswers(round, null)).toBeNull();
    expect(sanitizeDailyAnswers(round, { c1: 'bear' })).toBeNull();
    expect(sanitizeDailyAnswers(round, ['bear'])).toBeNull();
    expect(sanitizeDailyAnswers(round, [{ categoryId: 'c1', text: 5 }])).toBeNull();
    expect(sanitizeDailyAnswers(round, Array.from({ length: 11 }, () => ({ categoryId: 'c1', text: 'b' })))).toBeNull();
  });
});

describe('scoring a day', () => {
  it('gives a lone player 1 point for each accepted answer', () => {
    const [result] = scoreDay([entry('a', [answer('c1', 'bear'), answer('c2', 'bread'), answer('c3', 'cat', { accepted: false, key: '' })])]);
    expect(result.score).toBe(2);
    expect(result.answers.map((a) => a.points)).toEqual([1, 1, 0]);
    expect(result.answers[0]).toMatchObject({ share: 1, rarity: 1, multiplier: 1 });
  });

  it('pays more for an answer fewer players gave', () => {
    // Ten players. c1: nine say "bear", one says "bison".
    const entries = Array.from({ length: 10 }, (_, i) => entry(`p${i}`, [answer('c1', i === 0 ? 'bison' : 'Bear!')], `2026-12-23T10:00:${10 + i}Z`));
    const results = scoreDay(entries);
    expect(results[0].answers[0]).toMatchObject({ share: 0.1, rarity: 3, points: 3 });
    expect(results[1].answers[0]).toMatchObject({ share: 0.9, rarity: 1, points: 1 });
    expect(results.map((r) => r.score)).toEqual([3, 1, 1, 1, 1, 1, 1, 1, 1, 1]);
  });

  it('counts share against all of the day\'s players, and per category', () => {
    const results = scoreDay([
      entry('a', [answer('c1', 'bear'), answer('c2', 'bear')]),
      entry('bb', [answer('c1', 'bear')]),
      entry('ccc', [answer('c2', 'bread')]),
      entry('dddd', []),
    ]);
    // c1 "bear": 2 of 4 players. c2 "bear": 1 of 4. The same word in another category is a different answer.
    expect(results[0].answers.map((a) => [a.share, a.rarity])).toEqual([[0.5, 2], [0.25, 2]]);
    expect(results[1].answers[0].rarity).toBe(2);
    expect(results[3].score).toBe(0);
  });

  it('applies the streak multiplier on top, in the order answered', () => {
    const signed = (c: string, text: string) => answer(c, text, { method: 'sign', firstTry: true });
    const [result] = scoreDay([
      entry('a', [signed('c1', 'bear'), signed('c2', 'bread'), signed('c3', 'boat'), answer('c4', 'bell'), signed('c5', 'bat')]),
    ]);
    // Alone, each answer is worth 1. Third in a row is 1.5x; typing breaks the streak.
    expect(result.answers.map((a) => a.multiplier)).toEqual([1, 1, 1.5, 1, 1]);
    expect(result.answers.map((a) => a.points)).toEqual([1, 1, 1.5, 1, 1]);
    expect(result.score).toBe(6); // 5.5 rounded
    expect(result.streakMax).toBe(3);
  });

  it('breaks the streak on a rejected answer and on a retry', () => {
    const [result] = scoreDay([
      entry('a', [
        answer('c1', 'bear', { method: 'sign', firstTry: true }),
        answer('c2', 'bread', { method: 'sign', firstTry: false }),
        answer('c3', 'cat', { accepted: false, key: '', method: 'sign', firstTry: false }),
        answer('c4', 'bell', { method: 'sign', firstTry: true }),
      ]),
    ]);
    expect(result.streakMax).toBe(1);
    expect(result.answers.map((a) => a.multiplier)).toEqual([1, 1, 1, 1]);
  });
});

describe('ranking a day', () => {
  const r = (userId: string, score: number, createdAt: string) => ({ userId, score, createdAt });

  it('orders by score and shares a rank between equal scores', () => {
    expect(
      rankDay([r('a', 5, '2026-12-23T10:00:03Z'), r('b', 9, '2026-12-23T10:00:02Z'), r('c', 5, '2026-12-23T10:00:01Z'), r('d', 2, '2026-12-23T10:00:00Z')]),
    ).toEqual([
      { userId: 'b', score: 9, rank: 1 },
      { userId: 'c', score: 5, rank: 2 }, // tied with a; submitted first, so listed first
      { userId: 'a', score: 5, rank: 2 },
      { userId: 'd', score: 2, rank: 4 }, // the rank after a two-way tie for 2nd is 4th
    ]);
  });

  it('ranks everyone first when all scores are equal, and handles nobody', () => {
    expect(rankDay([r('a', 3, '1'), r('b', 3, '2'), r('c', 3, '3')]).map((x) => x.rank)).toEqual([1, 1, 1]);
    expect(rankDay([])).toEqual([]);
  });
});
