import { ANY_WORD_CATEGORY_IDS, isMadeOfKnownWords } from './words';

/** Trims and collapses runs of whitespace. Keeps the player's casing for display. */
export function cleanAnswer(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim();
}

/**
 * Canonical form used for comparisons: cleaned, lowercased, accents removed.
 * Two answers with the same normalized form are "the same" answer.
 */
export function normalizeAnswer(raw: string): string {
  return cleanAnswer(raw)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export type AnswerStatus = 'empty' | 'valid' | 'wrong-letter' | 'not-a-word';

/**
 * An answer counts only if its first character is the round letter and it is
 * made of real words (see words.ts). Give the category so that the ones whose
 * answers are names and titles skip the word check; without it, the words are
 * always checked.
 */
export function checkAnswer(raw: string, letter: string, categoryId?: string): AnswerStatus {
  const normalized = normalizeAnswer(raw);
  if (normalized.length === 0) return 'empty';
  const first = normalizeAnswer(letter).charAt(0);
  if (first === '' || !normalized.startsWith(first)) return 'wrong-letter';
  if (categoryId !== undefined && ANY_WORD_CATEGORY_IDS.includes(categoryId)) return 'valid';
  return isMadeOfKnownWords(normalized) ? 'valid' : 'not-a-word';
}
