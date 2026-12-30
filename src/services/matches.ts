/**
 * Turn-based matches, from the app's side. Everything about a match (who is in
 * it, the round, the scores) comes from the server: src/server/matches.ts.
 */
import type { AnswerSheet, Category, MatchMode, Round } from '@/game';
import type { MatchSummary } from '@/server/matches';

import { apiCall, type ApiResult } from './api';
import { enableMatchNotifications } from './push';

export type { MatchResultAnswer, MatchStatus, MatchSummary, SeatState } from '@/server/matches';

export interface MatchRoundStart {
  match: MatchSummary;
  round: { letter: string; categories: Category[]; timerSeconds: number };
  startedAt: string;
  /**
   * Seconds left on the round's clock, by the server's clock. The full time on
   * a first start; less when a round is opened again, which carries on from
   * when it was started.
   */
  secondsLeft: number;
  /** After this the server no longer takes the answers. */
  answersDueAt: string;
}

/** Joins the waiting match of that mode (1v1, or a group of up to 4), or opens one. */
export async function findMatch(mode: MatchMode): Promise<ApiResult<{ match: MatchSummary }>> {
  const result = await apiCall<{ match: MatchSummary }>('/api/matches/find', { method: 'POST', body: { mode } });
  // The moment a notification becomes useful: the match may begin, and finish, while the player is away.
  // The system asks for permission the first time only. Not waited for: the match opens meanwhile.
  if (result.ok) void enableMatchNotifications({ ask: true });
  return result;
}

/** The player's matches, newest first. */
export function fetchMatches(): Promise<ApiResult<{ matches: MatchSummary[] }>> {
  return apiCall('/api/matches/list');
}

/** One match. `results` is there once it is finished. */
export function fetchMatch(matchId: string): Promise<ApiResult<{ match: MatchSummary }>> {
  return apiCall(`/api/matches/detail?id=${encodeURIComponent(matchId)}`);
}

/** Reveals the round and starts the player's clock. Calling it again returns the same round and deadline. */
export function startMatchRound(matchId: string): Promise<ApiResult<MatchRoundStart>> {
  return apiCall('/api/matches/start', { method: 'POST', body: { matchId } });
}

export function submitMatchAnswers(matchId: string, answers: { categoryId: string; text: string }[]): Promise<ApiResult<{ match: MatchSummary }>> {
  return apiCall('/api/matches/submit', { method: 'POST', body: { matchId, answers } });
}

/** What to tell a player whose match was cancelled because nobody else joined in time. */
export const NO_PLAYERS_TEXT = 'Sorry, no players are available right now. Try again in a few minutes.';

/** The match has begun (it is full, or its wait for players is over) and the player can start their round. */
export function canStartRound(match: Pick<MatchSummary, 'status' | 'joinsCloseAt' | 'me'>): boolean {
  return (match.status === 'open' || match.status === 'full') && match.joinsCloseAt === null && match.me.state === 'waiting';
}

/** A started match's round, as the play screen takes it. */
export function roundFromMatch(start: MatchRoundStart): Round {
  return { id: `match-${start.match.id}`, letter: start.round.letter, categories: start.round.categories, timerSeconds: start.round.timerSeconds };
}

/** The answers of a finished round, ready to send: one entry per category. */
export function matchAnswersFrom(round: Round, answers: AnswerSheet): { categoryId: string; text: string }[] {
  return round.categories.map((c) => ({ categoryId: c.id, text: answers[c.id] ?? '' }));
}
