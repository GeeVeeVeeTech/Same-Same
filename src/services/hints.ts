/** Hints, from the app's side: spend one and get an example answer. The balance lives on the server. */
import { apiCall, type ApiResult } from './api';

export interface HintSpent {
  answer: string;
  /** Hints left after this one. */
  balance: number;
}

export function spendHint(categoryId: string, letter: string): Promise<ApiResult<HintSpent>> {
  return apiCall<HintSpent>('/api/hints/spend', { method: 'POST', body: { categoryId, letter } });
}

/** What to tell the player when a hint could not be used. */
export function hintFailureText(code: string, message: string): string {
  switch (code) {
    case 'no_hint':
      return 'There is no hint for this one. No hint was used.';
    case 'no_hints':
      return 'You have no hints left. Play a scored Daily Letter to earn one, or get more from Account.';
    case 'daily_in_play':
      return 'Hints cannot be used for today\'s Daily Letter until you have played it.';
    case 'match_in_play':
      return 'Hints cannot be used in a multiplayer match.';
    case 'signed-out':
    case 'unauthorized':
      return 'Sign in to use hints.';
    default:
      return `The hint could not be used: ${message}`;
  }
}
