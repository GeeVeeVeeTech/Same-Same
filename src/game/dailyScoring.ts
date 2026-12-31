/**
 * Scoring a day of the Daily Letter. Runs on the server only: the app sends
 * answers, never scores.
 *
 * For every accepted answer:
 *   rarity      max(1, round(3 * (1 - share)))          (rarity.ts)
 *   multiplier  from the sign streak it reached          (streak.ts)
 *   points      rarity * multiplier
 * A player's score is the sum, rounded to a whole number.
 *
 * `share` depends on everyone who has played the day, so a score moves until
 * the day is over: it is provisional when submitted and final after the
 * day-end recompute.
 */
import { cleanAnswer } from './answers';
import { answerKey, rarityPoints } from './rarity';
import { checkSheet } from './sheet';
import { walkStreak } from './streak';
import type { AnswerSheet, Round } from './types';

export type AnswerMethod = 'sign' | 'typed';

export const MAX_DAILY_ANSWER_LENGTH = 60;

/** One answer as kept in daily_scores.answers. The array is in the order the answers were given. */
export interface StoredDailyAnswer {
  categoryId: string;
  /** Cleaned text, for display. */
  text: string;
  /** Comparison form (answerKey). Empty for a blank answer. */
  key: string;
  /** Counts: right letter, real words, and not already given for an earlier category. Decided here, never by the app. */
  accepted: boolean;
  method: AnswerMethod;
  /** Signed and accepted on the first attempt, as the app reported it. */
  firstTry: boolean;
}

/**
 * Turns what the app sent into what is stored. Returns null when it is not a
 * list of answers at all. Unknown categories and repeats of a category are
 * dropped; missing categories count as blank. `accepted` is worked out here.
 */
export function sanitizeDailyAnswers(round: Round, input: unknown): StoredDailyAnswer[] | null {
  if (!Array.isArray(input) || input.length > round.categories.length * 2) return null;
  const known = new Set(round.categories.map((c) => c.id));
  const sheet: AnswerSheet = {};
  const sent: { categoryId: string; text: string; signed: boolean; firstTry: boolean }[] = [];
  for (const item of input) {
    if (typeof item !== 'object' || item === null) return null;
    const { categoryId, text, method, firstTry } = item as Record<string, unknown>;
    if (typeof categoryId !== 'string' || typeof text !== 'string') return null;
    if (!known.has(categoryId) || categoryId in sheet) continue;
    const clean = Array.from(cleanAnswer(text)).slice(0, MAX_DAILY_ANSWER_LENGTH).join('').trim();
    sheet[categoryId] = clean;
    sent.push({ categoryId, text: clean, signed: method === 'sign', firstTry: firstTry === true });
  }
  // Checked as a whole sheet, because an answer given twice counts once.
  const checked = checkSheet(round, sheet);
  const accepts = new Set(round.categories.filter((_, i) => checked[i].status === 'valid').map((c) => c.id));
  return sent.map(({ categoryId, text, signed, firstTry }): StoredDailyAnswer => {
    const accepted = accepts.has(categoryId);
    return {
      categoryId,
      text,
      key: accepted ? answerKey(text) : '',
      accepted,
      method: signed ? 'sign' : 'typed',
      firstTry: signed && accepted && firstTry,
    };
  });
}

export interface DailyEntry {
  userId: string;
  /** ISO time the entry was submitted. Earlier entries are listed first among equal scores. */
  createdAt: string;
  answers: StoredDailyAnswer[];
}

export interface DailyScoredAnswer {
  categoryId: string;
  text: string;
  accepted: boolean;
  /** Fraction of the day's players with the same answer for this category. 0 when not accepted. */
  share: number;
  rarity: number;
  multiplier: number;
  points: number;
}

export interface DailyResult {
  userId: string;
  createdAt: string;
  score: number;
  streakMax: number;
  answers: DailyScoredAnswer[];
}

/** Scores everyone who played a day, against each other. */
export function scoreDay(entries: readonly DailyEntry[]): DailyResult[] {
  const players = entries.length;
  // category -> answer key -> how many players gave it. A player counts once per category.
  const counts = new Map<string, Map<string, number>>();
  for (const entry of entries) {
    for (const answer of entry.answers) {
      if (!answer.accepted || !answer.key) continue;
      const byKey = counts.get(answer.categoryId) ?? new Map<string, number>();
      byKey.set(answer.key, (byKey.get(answer.key) ?? 0) + 1);
      counts.set(answer.categoryId, byKey);
    }
  }

  return entries.map((entry) => {
    const { steps, max } = walkStreak(entry.answers.map((a) => a.accepted && a.method === 'sign' && a.firstTry));
    let total = 0;
    const answers = entry.answers.map((answer, i): DailyScoredAnswer => {
      if (!answer.accepted || !answer.key) {
        return { categoryId: answer.categoryId, text: answer.text, accepted: false, share: 0, rarity: 0, multiplier: 1, points: 0 };
      }
      const share = (counts.get(answer.categoryId)?.get(answer.key) ?? 1) / players;
      const rarity = rarityPoints(share);
      const multiplier = steps[i].multiplier;
      const points = rarity * multiplier;
      total += points;
      return { categoryId: answer.categoryId, text: answer.text, accepted: true, share, rarity, multiplier, points };
    });
    return { userId: entry.userId, createdAt: entry.createdAt, score: Math.round(total), streakMax: max, answers };
  });
}

export interface RankedResult {
  userId: string;
  score: number;
  /** 1 is best. Equal scores share a rank, and the next rank skips: 1, 1, 3. */
  rank: number;
}

/** Best score first. Among equal scores, whoever submitted first is listed first; they share the rank. */
export function rankDay(results: readonly Pick<DailyResult, 'userId' | 'score' | 'createdAt'>[]): RankedResult[] {
  const sorted = [...results].sort(
    (a, b) => b.score - a.score || (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0) || (a.userId < b.userId ? -1 : 1),
  );
  let rank = 0;
  return sorted.map((result, i) => {
    if (i === 0 || result.score !== sorted[i - 1].score) rank = i + 1;
    return { userId: result.userId, score: result.score, rank };
  });
}
