import type { Round } from '@/game';

import { canStartRound, matchAnswersFrom, roundFromMatch, secondsLeft, type MatchRoundStart } from '../matches';

jest.mock('../api', () => ({ apiCall: jest.fn() }));

const round: Round = {
  id: 'match-m1',
  letter: 'B',
  timerSeconds: 180,
  categories: [
    { id: 'animal', text: 'An animal' },
    { id: 'food', text: 'Something you eat' },
  ],
};

const T0 = Date.parse('2026-12-30T12:00:00Z');
const start = {
  match: { id: 'm1' },
  round: { letter: 'B', categories: round.categories, timerSeconds: 180 },
  startedAt: new Date(T0).toISOString(),
  answersDueAt: new Date(T0 + 15 * 60_000).toISOString(),
} as MatchRoundStart;

describe('match helpers', () => {
  it('turns a started match into a round for the play screen', () => {
    expect(roundFromMatch(start)).toEqual(round);
  });

  it('sends one answer per category, blank where there is none', () => {
    expect(matchAnswersFrom(round, { food: 'Bread', other: 'Bus' })).toEqual([
      { categoryId: 'animal', text: '' },
      { categoryId: 'food', text: 'Bread' },
    ]);
  });

  it('lets a round be started only once the match has begun', () => {
    const waiting = { state: 'waiting' } as MatchRoundStart['match']['me'];
    expect(canStartRound({ status: 'open', joinsCloseAt: '2026-12-30T12:02:00.000Z', me: waiting })).toBe(false);
    expect(canStartRound({ status: 'open', joinsCloseAt: null, me: waiting })).toBe(true);
    expect(canStartRound({ status: 'full', joinsCloseAt: null, me: waiting })).toBe(true);
    expect(canStartRound({ status: 'full', joinsCloseAt: null, me: { ...waiting, state: 'done' } })).toBe(false);
    expect(canStartRound({ status: 'cancelled', joinsCloseAt: null, me: waiting })).toBe(false);
  });

  it('carries the clock on from when the round was started', () => {
    expect(secondsLeft(start, T0)).toBe(180);
    expect(secondsLeft(start, T0 + 61_500)).toBe(119);
    expect(secondsLeft(start, T0 + 10 * 60_000)).toBe(0);
    // A phone whose clock is behind the server's never gets more than the full time.
    expect(secondsLeft(start, T0 - 30_000)).toBe(180);
  });
});
