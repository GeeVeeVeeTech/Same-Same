/**
 * Rarity scoring for the Daily Letter: the fewer players who gave an answer,
 * the more it is worth.
 *
 *   share  = players who gave this answer for this category / all of the day's players
 *   points = max(1, round(3 * (1 - share)))
 *
 * So an answer nobody else gave is worth 3 (with enough players), one that
 * half the players gave is worth 2, and one that almost everyone gave is worth 1.
 * An accepted answer is never worth less than 1.
 */
import { normalizeAnswer, withoutArticle } from './answers';

export const RARITY_MAX_POINTS = 3;

export function rarityPoints(share: number): number {
  const clamped = Math.min(1, Math.max(0, Number.isFinite(share) ? share : 1));
  return Math.max(1, Math.round(RARITY_MAX_POINTS * (1 - clamped)));
}

/**
 * The form answers are compared in: lowercase, no accents, no punctuation,
 * no leading a / an / the, single spaces. "The Hobbit" and "hobbit" are the same answer, and so are "Ice-cream", "ice cream" and "Ice  Cream!" are the same answer.
 */
export function answerKey(raw: string): string {
  return withoutArticle(normalizeAnswer(raw))
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}
