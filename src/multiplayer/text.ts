/** The words the multiplayer screens use. Plain functions, so they are tested without rendering anything. */
import { ordinal } from '@/daily/text';
import type { MatchAnswerStatus, MatchMode, PassAndPlayResults } from '@/game';
import type { MatchSummary, SeatState } from '@/services/matches';

export function modeLabel(mode: MatchMode): string {
  return mode === '1v1' ? '1v1' : 'Group';
}

export function pointsLabel(points: number): string {
  return `${points} ${points === 1 ? 'point' : 'points'}`;
}

/** "Ann", "Ann and Bob", "Ann, Bob and Cat". */
export function listNames(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** Where a finished player came: "1st", "Tied for 1st", "3rd". */
export function placeText(rank: number, ranks: readonly number[]): string {
  const tied = ranks.filter((r) => r === rank).length > 1;
  return tied ? `Tied for ${ordinal(rank)}` : ordinal(rank);
}

/** One line for a match in the list of the player's matches. */
export function matchStatusText(match: Pick<MatchSummary, 'status' | 'joinsCloseAt' | 'me' | 'players'>): string {
  if (match.status === 'cancelled') return 'No players joined';
  if (match.status === 'finished') {
    if (match.me.rank === null || match.me.score === null) return 'Finished';
    const ranks = match.players.flatMap((p) => p.rank ?? []);
    const place = match.me.rank === 1 && ranks.filter((r) => r === 1).length === 1 ? 'You won' : placeText(match.me.rank, ranks);
    return `${place} · ${pointsLabel(match.me.score)}`;
  }
  if (match.joinsCloseAt !== null) return 'Looking for players';
  switch (match.me.state) {
    case 'waiting':
      return 'Your turn to play';
    case 'playing':
      return 'Your round is in progress';
    case 'done':
      return 'Waiting for the other players';
    case 'forfeit':
      return 'You ran out of time';
  }
}

/** What a player in a match is doing, next to their name. */
export function seatStateText(state: SeatState, me: boolean): string {
  switch (state) {
    case 'waiting':
      return me ? 'Not played yet' : 'Has not played yet';
    case 'playing':
      return 'Playing now';
    case 'done':
      return 'Played';
    case 'forfeit':
      return 'Ran out of time';
  }
}

/** How one answer scored, e.g. "+1", "Same as Bob · 0". Never colour alone: each has its own mark. */
export function answerOutcome(status: MatchAnswerStatus, sharedWith: readonly string[], repeated = false): { mark: string; text: string } {
  switch (status) {
    case 'unique':
      return { mark: '✓', text: '+1' };
    case 'duplicate':
      return { mark: '=', text: `Same as ${listNames(sharedWith)} · 0` };
    case 'rejected':
      return { mark: '✗', text: repeated ? 'Already used · 0' : 'Not accepted · 0' };
    case 'blank':
      return { mark: '✗', text: 'No answer' };
  }
}

/** One player on the results screen, however the game was played. */
export interface ResultPlayer {
  key: string;
  name: string;
  /** The person holding this phone, in a turn-based match. */
  me?: boolean;
  score: number;
  rank: number;
  /** Did not play in time. */
  forfeit?: boolean;
  /** One per category, in the round's order. `sharedWith` holds the other players' names. */
  answers: { text: string; status: MatchAnswerStatus; points: number; sharedWith: string[]; repeated?: boolean }[];
}

/** The headline of a results screen: "Ann wins", "You win", "Ann and Bob tie". */
export function winnerText(players: readonly ResultPlayer[]): string {
  const winners = players.filter((p) => p.rank === 1);
  if (winners.length === 0) return 'Round finished';
  if (winners.length === players.length && players.length > 1) return 'It\'s a tie';
  if (winners.length === 1) return winners[0].me ? 'You win' : `${winners[0].name} wins`;
  return `${listNames(winners.map((p) => (p.me ? 'You' : p.name)))} tie`;
}

/** Pass and play results, for the results view. */
export function resultPlayersFromPass(results: PassAndPlayResults): ResultPlayer[] {
  const nameOf = new Map(results.players.map((p) => [p.playerId, p.name]));
  const rankOf = new Map(results.ranks.map((r) => [r.playerId, r.rank]));
  return results.players.map((p) => ({
    key: p.playerId,
    name: p.name,
    score: p.score,
    rank: rankOf.get(p.playerId) ?? results.players.length,
    answers: p.answers.map((a) => ({ text: a.text, status: a.status, points: a.points, repeated: a.repeated, sharedWith: a.sharedWith.flatMap((id) => nameOf.get(id) ?? []) })),
  }));
}

/** A finished match's results, for the results view. Empty when the match has none. */
export function resultPlayersFromMatch(match: Pick<MatchSummary, 'results'>): ResultPlayer[] {
  const players = match.results?.players ?? [];
  const nameOf = new Map(players.map((p) => [p.seat, p.me ? 'you' : p.name]));
  return players.map((p) => ({
    key: `seat-${p.seat}`,
    name: p.name,
    me: p.me,
    score: p.score,
    rank: p.rank,
    forfeit: p.forfeit,
    answers: p.answers.map((a) => ({ text: a.text, status: a.status, points: a.points, repeated: a.repeated, sharedWith: a.sharedWith.flatMap((seat) => nameOf.get(seat) ?? []) })),
  }));
}
