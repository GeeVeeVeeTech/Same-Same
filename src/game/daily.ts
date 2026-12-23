/**
 * The Daily Letter: one letter and one set of categories for everyone, each
 * UTC day. Both come from the date alone, so the app and the server work them
 * out separately and agree.
 */
import { DEFAULT_CATEGORY_COUNT, pickCategories } from './categories';
import { DEFAULT_EXCLUDED_LETTERS, pickLetter } from './letters';
import { seededRng } from './rng';
import type { Category, Round } from './types';

/** Letters never used for the daily: too few common answers. */
export const DAILY_EXCLUDED_LETTERS: readonly string[] = DEFAULT_EXCLUDED_LETTERS;
export const DAILY_CATEGORY_COUNT = DEFAULT_CATEGORY_COUNT;
export const DAILY_TIMER_SECONDS = 180;

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** The UTC calendar date, as YYYY-MM-DD. */
export function utcDate(now: Date | number): string {
  return new Date(now).toISOString().slice(0, 10);
}

/** A real calendar date in YYYY-MM-DD form. */
export function isDateString(value: unknown): value is string {
  if (typeof value !== 'string' || !DATE.test(value)) return false;
  const time = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(time) && utcDate(time) === value;
}

export function addDays(date: string, days: number): string {
  return utcDate(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000);
}

/** FNV-1a over the date. Stable across devices and JavaScript engines. */
export function dailySeed(date: string): number {
  let hash = 0x811c9dc5;
  for (const char of `same-same:daily:${date}`) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * The round for a date. The bank is sorted by id first, so the order of the
 * bank file does not change the result. (Adding or removing categories does
 * change future days: the app and the server must ship the same bank.)
 */
export function dailyRound(date: string, bank: readonly Category[]): Round {
  if (!isDateString(date)) throw new Error(`Not a date: ${date}`);
  const rng = seededRng(dailySeed(date));
  const sorted = [...bank].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const letter = pickLetter(DAILY_EXCLUDED_LETTERS, rng);
  const categories = pickCategories(sorted, DAILY_CATEGORY_COUNT, rng);
  return { id: `daily-${date}`, letter, categories, timerSeconds: DAILY_TIMER_SECONDS };
}
