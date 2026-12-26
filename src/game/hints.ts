/**
 * Hints: a player spends one to have an example answer filled in for a category.
 *
 * The example answers are a pre-written list (src/data/hintAnswers.json), one
 * per category and letter, or null where there is no well-known answer. The
 * list is read on the server only, so it is not shipped inside the app.
 *
 * Pure logic, shared by the app (the numbers in the text) and the server.
 */
import { checkAnswer, cleanAnswer } from './answers';

/** Hints a new account starts with. The database default; see supabase/migrations. */
export const STARTER_HINTS = 3;
/** Hints earned by a scored Daily Letter play. */
export const HINTS_PER_SCORED_DAILY = 1;

/** categoryId -> uppercase letter -> example answer, or null when there is none. */
export type HintAnswers = Readonly<Record<string, Readonly<Record<string, string | null>>>>;

/** The example answer for a category and letter. Null when the list has none that starts with the letter. */
export function hintAnswerFor(answers: HintAnswers, categoryId: string, letter: string): string | null {
  const byLetter = Object.prototype.hasOwnProperty.call(answers, categoryId) ? answers[categoryId] : undefined;
  const key = letter.trim().toUpperCase();
  const raw = byLetter && Object.prototype.hasOwnProperty.call(byLetter, key) ? byLetter[key] : null;
  if (typeof raw !== 'string') return null;
  const answer = cleanAnswer(raw);
  return checkAnswer(answer, key) === 'valid' ? answer : null;
}
