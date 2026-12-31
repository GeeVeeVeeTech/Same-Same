/** Wording shared by the Daily Letter screens. */
import type { DailyScoredAnswer, SheetStatus } from '@/game';

/** "2026-12-23" -> "23 December 2026". The Daily Letter runs on UTC days. */
export function longDate(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  return `${day} ${MONTHS[month - 1] ?? ''} ${year}`;
}

export function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
}

/** "3rd of 41" */
export function rankText(rank: number, players: number): string {
  return `${ordinal(rank)} of ${players}`;
}

/** Points without a trailing ".0": 3, 4.5 */
export function pointsText(points: number): string {
  return Number.isInteger(points) ? String(points) : points.toFixed(1);
}

/** Why an answer scored what it did, e.g. "Only you · ×1.5 streak". */
export function answerDetail(answer: DailyScoredAnswer, players: number, letter: string, status?: SheetStatus): string {
  if (!answer.accepted) {
    if (!answer.text) return 'No answer';
    if (status === 'repeated') return 'Already used';
    return status === 'not-a-word' ? 'Not a word we know' : `Does not start with ${letter}`;
  }
  const others = Math.round(answer.share * players) - 1;
  const who = others <= 0 ? 'Only you' : others === 1 ? '1 other player' : `${others} other players`;
  return answer.multiplier > 1 ? `${who} · ×${answer.multiplier} streak` : who;
}
