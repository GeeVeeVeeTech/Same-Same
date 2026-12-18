import bank from '../../data/categories.json';
import { pickCategories } from '../categories';
import { seededRng } from '../rng';
import { DEFAULT_ROUND_CONFIG, createRound, rerollLetter } from '../round';

describe('category bank', () => {
  it('has unique ids and non-empty text, with room for several rounds', () => {
    const ids = bank.categories.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(bank.categories.every((c) => c.id && c.text.trim())).toBe(true);
    expect(bank.categories.length).toBeGreaterThanOrEqual(48);
  });
});

describe('pickCategories', () => {
  it('deals 12 distinct categories by default', () => {
    const picked = pickCategories(bank.categories, undefined, seededRng(42));
    expect(picked).toHaveLength(12);
    expect(new Set(picked.map((c) => c.id)).size).toBe(12);
  });

  it('is deterministic for a seed and varies across seeds', () => {
    const a = pickCategories(bank.categories, 12, seededRng(1)).map((c) => c.id);
    const b = pickCategories(bank.categories, 12, seededRng(1)).map((c) => c.id);
    const c = pickCategories(bank.categories, 12, seededRng(2)).map((c) => c.id);
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
  });

  it('throws when the bank is too small', () => {
    expect(() => pickCategories(bank.categories.slice(0, 5), 12)).toThrow();
  });
});

describe('createRound', () => {
  it('builds a round from the config', () => {
    const round = createRound(DEFAULT_ROUND_CONFIG, bank.categories, seededRng(9));
    expect(round.categories).toHaveLength(12);
    expect(round.timerSeconds).toBe(180);
    expect(round.letter).toMatch(/^[A-Z]$/);
    expect(DEFAULT_ROUND_CONFIG.excludedLetters).not.toContain(round.letter);
  });

  it('re-rolls only the letter', () => {
    const round = createRound(DEFAULT_ROUND_CONFIG, bank.categories, seededRng(9));
    const next = rerollLetter(round, DEFAULT_ROUND_CONFIG, seededRng(10));
    expect(next.letter).not.toBe(round.letter);
    expect(next.categories).toBe(round.categories);
  });
});
