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

export type AnswerStatus = 'empty' | 'valid' | 'wrong-letter';

/** An answer counts only if its first character is the round letter. */
export function checkAnswer(raw: string, letter: string): AnswerStatus {
  const normalized = normalizeAnswer(raw);
  if (normalized.length === 0) return 'empty';
  const first = normalizeAnswer(letter).charAt(0);
  return first !== '' && normalized.startsWith(first) ? 'valid' : 'wrong-letter';
}

export function isValidAnswer(raw: string, letter: string): boolean {
  return checkAnswer(raw, letter) === 'valid';
}
