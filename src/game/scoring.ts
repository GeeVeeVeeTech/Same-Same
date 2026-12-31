import { cleanAnswer, normalizeAnswer } from './answers';
import { checkSheet, type SheetStatus } from './sheet';
import type { AnswerSheet, Round } from './types';

export interface PlayerSubmission {
  playerId: string;
  answers: AnswerSheet;
}

export interface ScoredAnswer {
  categoryId: string;
  /** Cleaned answer for display. */
  answer: string;
  /** Normalized form, for comparing answers across players. */
  normalized: string;
  status: SheetStatus | 'duplicate';
  points: number;
}

export interface PlayerScore {
  playerId: string;
  answers: ScoredAnswer[];
  total: number;
}

export interface RoundScore {
  roundId: string;
  /** Highest total a single player could have scored. */
  maxPoints: number;
  players: PlayerScore[];
}

/**
 * Scoring strategy. It takes every player's sheet at once so that rules which
 * compare players (duplicate cancellation, voting) fit without changing callers.
 */
export interface Scorer {
  readonly id: string;
  scoreRound(round: Round, submissions: readonly PlayerSubmission[]): RoundScore;
}

/** One point per answer that counts. The same answer given twice in a round counts once (sheet.ts). */
export const basicScorer: Scorer = {
  id: 'basic',
  scoreRound(round, submissions) {
    return {
      roundId: round.id,
      maxPoints: round.categories.length,
      players: submissions.map(({ playerId, answers }) => {
        const checked = checkSheet(round, answers);
        const scored = round.categories.map((category, i): ScoredAnswer => {
          const raw = answers[category.id] ?? '';
          const { status } = checked[i];
          return {
            categoryId: category.id,
            answer: cleanAnswer(raw),
            normalized: normalizeAnswer(raw),
            status,
            points: status === 'valid' ? 1 : 0,
          };
        });
        return { playerId, answers: scored, total: scored.reduce((sum, a) => sum + a.points, 0) };
      }),
    };
  },
};

export const SOLO_PLAYER_ID = 'solo';

/** Convenience for the single-player game. */
export function scoreSolo(round: Round, answers: AnswerSheet, scorer: Scorer = basicScorer): PlayerScore {
  return scorer.scoreRound(round, [{ playerId: SOLO_PLAYER_ID, answers }]).players[0];
}
