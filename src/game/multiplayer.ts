/**
 * Scoring a multiplayer round: turn-based matches and pass and play.
 *
 * Everyone plays the same letter and the same categories. Afterwards the
 * answers are compared, category by category:
 *
 *   - an accepted answer nobody else gave for that category   1 point
 *   - an accepted answer two or more players gave             0 points, for each of them
 *   - an answer the player already gave for an earlier category   0 points
 *   - a blank answer, one that does not start with the letter, or a made-up word   0 points
 *
 * Answers are compared in the form answerKey gives: "Ice-cream" and
 * "ice cream" are the same answer.
 */
import { cleanAnswer } from './answers';
import { answerKey } from './rarity';
import { checkSheet } from './sheet';
import type { AnswerSheet, Round } from './types';

export const MATCH_MIN_PLAYERS = 2;
export const MATCH_MAX_PLAYERS = 4;
export const MATCH_TIMER_SECONDS = 180;
export const MAX_MATCH_ANSWER_LENGTH = 60;

/**
 * The two kinds of turn-based match. Each has its own queue.
 *   1v1    two players, head to head
 *   group  up to four players; begins with two or three when no more join in time
 */
export type MatchMode = '1v1' | 'group';

export const MATCH_MODE_SEATS: Record<MatchMode, number> = { '1v1': MATCH_MIN_PLAYERS, group: MATCH_MAX_PLAYERS };

export function isMatchMode(value: unknown): value is MatchMode {
  return value === '1v1' || value === 'group';
}

/** The mode of a match with that many seats. */
export function matchModeFor(seats: number): MatchMode {
  return seats <= MATCH_MODE_SEATS['1v1'] ? '1v1' : 'group';
}

/** One answer as it is stored and compared. A sheet has one for every category, in the round's order. */
export interface MatchAnswer {
  categoryId: string;
  /** Cleaned text, for display. */
  text: string;
  /** Comparison form (answerKey). Empty unless accepted. */
  key: string;
  /** Non-empty, starts with the round's letter, is made of real words, and was not already given for an earlier category. */
  accepted: boolean;
}

/** A player's answer sheet as match answers: one per category, blank where there is none. */
export function matchAnswersFromSheet(round: Round, sheet: AnswerSheet): MatchAnswer[] {
  const cut: AnswerSheet = {};
  for (const { id } of round.categories) cut[id] = Array.from(cleanAnswer(sheet[id] ?? '')).slice(0, MAX_MATCH_ANSWER_LENGTH).join('').trim();
  const checked = checkSheet(round, cut);
  return round.categories.map(({ id }, i) => {
    const accepted = checked[i].status === 'valid';
    return { categoryId: id, text: cut[id], key: accepted ? answerKey(cut[id]) : '', accepted };
  });
}

/** A sheet with every answer blank: what a player who never played is scored on. */
export function blankMatchAnswers(round: Round): MatchAnswer[] {
  return matchAnswersFromSheet(round, {});
}

/**
 * Turns what the app sent ([{ categoryId, text }]) into what is stored. Null
 * when it is not a list of answers at all. Unknown categories and repeats of a
 * category are dropped; missing categories are blank. `accepted` is worked out
 * here, never taken from the app.
 */
export function sanitizeMatchAnswers(round: Round, input: unknown): MatchAnswer[] | null {
  if (!Array.isArray(input) || input.length > round.categories.length * 2) return null;
  const known = new Set(round.categories.map((c) => c.id));
  const sheet: AnswerSheet = {};
  for (const item of input) {
    if (typeof item !== 'object' || item === null) return null;
    const { categoryId, text } = item as Record<string, unknown>;
    if (typeof categoryId !== 'string' || typeof text !== 'string') return null;
    if (!known.has(categoryId) || categoryId in sheet) continue;
    sheet[categoryId] = text;
  }
  return matchAnswersFromSheet(round, sheet);
}

export interface MatchSheet {
  playerId: string;
  answers: readonly MatchAnswer[];
}

export type MatchAnswerStatus = 'unique' | 'duplicate' | 'rejected' | 'blank';

export interface MatchScoredAnswer {
  categoryId: string;
  text: string;
  status: MatchAnswerStatus;
  points: number;
  /** The other players who gave the same answer. Empty unless it is a duplicate. */
  sharedWith: string[];
  /**
   * Rejected because the player already gave this answer for an earlier
   * category. Not a status of its own: older versions of the app would not know it.
   */
  repeated?: true;
}

export interface MatchPlayerResult {
  playerId: string;
  score: number;
  /** One per category, in the round's order. */
  answers: MatchScoredAnswer[];
}

/** Scores every player against the others. The result is in the order the sheets were given. */
export function scoreMatch(round: Round, sheets: readonly MatchSheet[]): MatchPlayerResult[] {
  // category -> answer key -> the players who gave it. A player counts once per category.
  const givenBy = new Map<string, Map<string, string[]>>();
  const byPlayer = new Map<string, Map<string, MatchAnswer>>();
  for (const sheet of sheets) {
    const mine = new Map<string, MatchAnswer>();
    for (const answer of sheet.answers) {
      if (mine.has(answer.categoryId)) continue;
      mine.set(answer.categoryId, answer);
      if (!answer.accepted || !answer.key) continue;
      const byKey = givenBy.get(answer.categoryId) ?? new Map<string, string[]>();
      byKey.set(answer.key, [...(byKey.get(answer.key) ?? []), sheet.playerId]);
      givenBy.set(answer.categoryId, byKey);
    }
    byPlayer.set(sheet.playerId, mine);
  }

  return sheets.map(({ playerId }) => {
    const mine = byPlayer.get(playerId) as Map<string, MatchAnswer>;
    const accepted = new Set([...mine.values()].flatMap((a) => (a.accepted && a.key ? [a.key] : [])));
    const answers = round.categories.map((category): MatchScoredAnswer => {
      const answer = mine.get(category.id);
      if (!answer || answer.text === '') return { categoryId: category.id, text: '', status: 'blank', points: 0, sharedWith: [] };
      if (!answer.accepted || !answer.key) {
        const rejected: MatchScoredAnswer = { categoryId: category.id, text: answer.text, status: 'rejected', points: 0, sharedWith: [] };
        return accepted.has(answerKey(answer.text)) ? { ...rejected, repeated: true } : rejected;
      }
      const others = (givenBy.get(category.id)?.get(answer.key) ?? []).filter((id) => id !== playerId);
      return others.length > 0
        ? { categoryId: category.id, text: answer.text, status: 'duplicate', points: 0, sharedWith: others }
        : { categoryId: category.id, text: answer.text, status: 'unique', points: 1, sharedWith: [] };
    });
    return { playerId, score: answers.reduce((sum, a) => sum + a.points, 0), answers };
  });
}

export interface MatchRank {
  playerId: string;
  score: number;
  /** 1 is best. Equal scores share a rank, and the next rank skips: 1, 1, 3. */
  rank: number;
}

/** Best score first. Players with equal scores share a rank and keep the order they were given in. */
export function rankMatch(results: readonly Pick<MatchPlayerResult, 'playerId' | 'score'>[]): MatchRank[] {
  const sorted = results.map((r, i) => ({ r, i })).sort((a, b) => b.r.score - a.r.score || a.i - b.i);
  let rank = 0;
  return sorted.map(({ r }, i) => {
    if (i === 0 || r.score !== sorted[i - 1].r.score) rank = i + 1;
    return { playerId: r.playerId, score: r.score, rank };
  });
}
