/** The Daily Letter, from the app's side: send answers, read the leaderboard. Scores always come from the server. */
import type { AnswerMethod, AnswerSheet, DailyScoredAnswer, InputMode, Round } from '@/game';

import { apiCall, type ApiResult } from './api';

export interface DailySubmitAnswer {
  categoryId: string;
  text: string;
  method: AnswerMethod;
  /** Signed and accepted on the first attempt. The server only believes it for signed answers. */
  firstTry: boolean;
}

export interface DailyOutcome {
  date: string;
  /** False while the day is open: the score can still move as more people play. */
  final: boolean;
  score: number;
  streakMax: number;
  rank: number | null;
  players: number;
  answers: DailyScoredAnswer[];
}

export interface DailyLeaderboard {
  date: string;
  final: boolean;
  players: number;
  top: { rank: number; name: string; score: number; me: boolean }[];
  /** Null when the player has not played that day. */
  me: { rank: number; score: number; streakMax: number; answers: DailyScoredAnswer[] } | null;
}

export type LeaderboardDay = 'today' | 'yesterday';

/**
 * The answers of a finished round, ready to send. For now they go in category
 * order and none is marked first-try, so the streak multiplier stays at 1x.
 */
export function dailyAnswersFrom(round: Round, answers: AnswerSheet, inputModes: Record<string, InputMode>): DailySubmitAnswer[] {
  return round.categories.map((category) => ({
    categoryId: category.id,
    text: answers[category.id] ?? '',
    method: inputModes[category.id] === 'asl' ? 'sign' : 'typed',
    firstTry: false,
  }));
}

export function submitDaily(date: string, answers: DailySubmitAnswer[]): Promise<ApiResult<DailyOutcome>> {
  return apiCall<DailyOutcome>('/api/daily/submit', { method: 'POST', body: { date, answers } });
}

export function fetchDailyLeaderboard(day: LeaderboardDay): Promise<ApiResult<DailyLeaderboard>> {
  return apiCall<DailyLeaderboard>(`/api/daily/leaderboard?day=${day}`);
}
