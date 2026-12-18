import { shuffle } from './rng';
import type { Category, Rng } from './types';

export const DEFAULT_CATEGORY_COUNT = 12;

/** Deals `count` distinct categories from the bank. */
export function pickCategories(
  bank: readonly Category[],
  count: number = DEFAULT_CATEGORY_COUNT,
  rng: Rng = Math.random,
): Category[] {
  const unique = Array.from(new Map(bank.map((c) => [c.id, c])).values());
  if (unique.length < count) {
    throw new Error(`Category bank has ${unique.length} categories; ${count} needed.`);
  }
  return shuffle(unique, rng).slice(0, count);
}
