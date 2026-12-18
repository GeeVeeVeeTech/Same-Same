import { randomInt } from './rng';
import type { Rng } from './types';

export const ALPHABET: readonly string[] = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

/** Letters with too few common answers. Excluded unless the player opts in. */
export const DEFAULT_EXCLUDED_LETTERS: readonly string[] = ['Q', 'U', 'V', 'X', 'Y', 'Z'];

function normalizeLetters(letters: readonly string[]): Set<string> {
  return new Set(letters.map((l) => l.trim().toUpperCase()).filter((l) => ALPHABET.includes(l)));
}

/** Letters that can be rolled, in alphabetical order. */
export function availableLetters(excluded: readonly string[] = DEFAULT_EXCLUDED_LETTERS): string[] {
  const skip = normalizeLetters(excluded);
  return ALPHABET.filter((l) => !skip.has(l));
}

/**
 * Picks the round letter. `avoid` lets a re-roll return a different letter
 * when more than one is available.
 */
export function pickLetter(
  excluded: readonly string[] = DEFAULT_EXCLUDED_LETTERS,
  rng: Rng = Math.random,
  avoid?: string,
): string {
  let pool = availableLetters(excluded);
  if (pool.length === 0) {
    throw new Error('No letters available: every letter is excluded.');
  }
  if (avoid && pool.length > 1) {
    pool = pool.filter((l) => l !== avoid.toUpperCase());
  }
  return pool[randomInt(pool.length, rng)];
}

/** Adds or removes a letter from an exclusion list. Never excludes the last letter. */
export function toggleExcludedLetter(excluded: readonly string[], letter: string): string[] {
  const l = letter.toUpperCase();
  const set = normalizeLetters(excluded);
  if (set.has(l)) {
    set.delete(l);
  } else if (set.size < ALPHABET.length - 1) {
    set.add(l);
  }
  return ALPHABET.filter((x) => set.has(x));
}
