/**
 * How each answer of a round was given: typed, signed or from a hint, in what
 * order, and whether a signed answer was accepted on the first attempt.
 *
 * The answer text itself lives in the AnswerSheet. This log is what the sign
 * streak (streak.ts) and the Daily Letter submission are worked out from.
 *
 * First try: the answer was signed, and it was the first signing attempt for
 * that category. A rejected read, pressing Redo while signing, or signing the
 * category a second time all use the first attempt up. Typing over a signed
 * answer, or taking a hint, makes it a typed or hinted answer.
 *
 * Pure logic. Nothing here imports React or Expo.
 */
import { checkAnswer } from './answers';
import { walkStreak, type StreakStep } from './streak';
import type { AnswerSheet, Round } from './types';

export type AnswerSource = 'typed' | 'sign' | 'hint';

export interface AnswerLogEntry {
  /** How the current answer was given. Null while the category has no answer. */
  source: AnswerSource | null;
  /** Signing attempts so far for this category: rejected reads, redos and accepted answers. */
  signAttempts: number;
  /** The current answer was signed and accepted on the first attempt. */
  firstTry: boolean;
}

export interface AnswerLog {
  entries: Record<string, AnswerLogEntry>;
  /** Category ids in the order their current answers were given. */
  order: string[];
}

export const EMPTY_ANSWER_LOG: AnswerLog = { entries: {}, order: [] };

const BLANK: AnswerLogEntry = { source: null, signAttempts: 0, firstTry: false };

/**
 * The player's answer for a category changed. `text` is the new answer.
 *
 * A signed or hinted answer is a new answer and moves to the end of the order.
 * Typing keeps the category's place while the player edits, and takes a place
 * when the field goes from empty to something.
 */
export function recordAnswer(log: AnswerLog, categoryId: string, text: string, source: AnswerSource): AnswerLog {
  const before = log.entries[categoryId] ?? BLANK;
  const without = log.order.filter((id) => id !== categoryId);

  if (text.trim() === '') {
    return { entries: { ...log.entries, [categoryId]: { ...before, source: null, firstTry: false } }, order: without };
  }
  if (source === 'sign') {
    const entry: AnswerLogEntry = { source, signAttempts: before.signAttempts + 1, firstTry: before.signAttempts === 0 };
    return { entries: { ...log.entries, [categoryId]: entry }, order: [...without, categoryId] };
  }
  const entry: AnswerLogEntry = { ...before, source, firstTry: false };
  const keepsPlace = source === 'typed' && before.source === 'typed' && log.order.includes(categoryId);
  return { entries: { ...log.entries, [categoryId]: entry }, order: keepsPlace ? log.order : [...without, categoryId] };
}

/** A signing attempt for the category gave no answer: a rejected read, or the player started over. */
export function recordSignMiss(log: AnswerLog, categoryId: string): AnswerLog {
  const before = log.entries[categoryId] ?? BLANK;
  return { ...log, entries: { ...log.entries, [categoryId]: { ...before, signAttempts: before.signAttempts + 1 } } };
}

export function answerSource(log: AnswerLog, categoryId: string): AnswerSource | null {
  return log.entries[categoryId]?.source ?? null;
}

/** The current answer keeps a sign streak going: signed, first attempt, and an answer that counts. */
export function keepsStreak(log: AnswerLog, categoryId: string, answers: AnswerSheet, letter: string): boolean {
  const entry = log.entries[categoryId];
  return entry?.source === 'sign' && entry.firstTry && checkAnswer(answers[categoryId] ?? '', letter, categoryId) === 'valid';
}

/** Category ids as they are sent and scored: answered ones in the order given, then the rest in round order. */
export function answerOrder(log: AnswerLog, round: Round, answers: AnswerSheet): string[] {
  const known = new Set(round.categories.map((c) => c.id));
  const answered = log.order.filter((id) => known.has(id) && (answers[id] ?? '').trim() !== '');
  const seen = new Set(answered);
  return [...answered, ...round.categories.map((c) => c.id).filter((id) => !seen.has(id))];
}

export interface LiveStreak extends StreakStep {
  /** The longest streak reached so far in the round. */
  max: number;
}

/** The sign streak as it stands, over the answers given so far. */
export function liveStreak(log: AnswerLog, round: Round, answers: AnswerSheet): LiveStreak {
  const known = new Set(round.categories.map((c) => c.id));
  const answered = log.order.filter((id) => known.has(id) && (answers[id] ?? '').trim() !== '');
  const { steps, max } = walkStreak(answered.map((id) => keepsStreak(log, id, answers, round.letter)));
  const last = steps[steps.length - 1];
  return { streak: last?.streak ?? 0, multiplier: last?.multiplier ?? 1, max };
}
