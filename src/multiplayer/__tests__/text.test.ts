import { beginTurn, createPassAndPlay, finishTurn, passAndPlayResults, type Round } from '@/game';
import type { MatchSummary } from '@/services/matches';

import {
  answerOutcome,
  listNames,
  matchStatusText,
  modeLabel,
  placeText,
  pointsLabel,
  resultPlayersFromMatch,
  resultPlayersFromPass,
  seatStateText,
  winnerText,
  type ResultPlayer,
} from '../text';

jest.mock('@/services/matches', () => ({}));

const player = (over: Partial<ResultPlayer>): ResultPlayer => ({ key: 'k', name: 'Ann', score: 0, rank: 1, answers: [], ...over });

describe('small words', () => {
  it('labels modes, points and lists of names', () => {
    expect([modeLabel('1v1'), modeLabel('group')]).toEqual(['1v1', 'Group']);
    expect([pointsLabel(0), pointsLabel(1), pointsLabel(7)]).toEqual(['0 points', '1 point', '7 points']);
    expect([listNames([]), listNames(['Ann']), listNames(['Ann', 'Bob']), listNames(['Ann', 'Bob', 'Cat'])]).toEqual(['', 'Ann', 'Ann and Bob', 'Ann, Bob and Cat']);
  });

  it('says where a player came, and when the place is shared', () => {
    expect(placeText(1, [1, 2, 3])).toBe('1st');
    expect(placeText(1, [1, 1, 3])).toBe('Tied for 1st');
    expect(placeText(3, [1, 1, 3])).toBe('3rd');
  });

  it('describes each answer with a mark and words', () => {
    expect(answerOutcome('unique', [])).toEqual({ mark: '✓', text: '+1' });
    expect(answerOutcome('duplicate', ['Bob', 'Cat'])).toEqual({ mark: '=', text: 'Same as Bob and Cat · 0' });
    expect(answerOutcome('rejected', [])).toEqual({ mark: '✗', text: 'Not accepted · 0' });
    expect(answerOutcome('blank', [])).toEqual({ mark: '✗', text: 'No answer' });
  });

  it('describes what each player is doing', () => {
    expect(seatStateText('waiting', true)).toBe('Not played yet');
    expect(seatStateText('waiting', false)).toBe('Has not played yet');
    expect([seatStateText('playing', false), seatStateText('done', true), seatStateText('forfeit', false)]).toEqual(['Playing now', 'Played', 'Ran out of time']);
  });
});

describe('matchStatusText', () => {
  const base = { status: 'full', joinsCloseAt: null, me: { state: 'waiting', rank: null, score: null }, players: [] } as unknown as MatchSummary;
  const withMe = (state: string, extra: object = {}) => ({ ...base, ...extra, me: { ...base.me, state } }) as MatchSummary;

  it('follows a match from looking for players to waiting for the others', () => {
    expect(matchStatusText({ ...base, status: 'open', joinsCloseAt: '2026-12-30T12:02:00.000Z' })).toBe('Looking for players');
    expect(matchStatusText(withMe('waiting'))).toBe('Your turn to play');
    expect(matchStatusText(withMe('waiting', { status: 'open' }))).toBe('Your turn to play');
    expect(matchStatusText(withMe('playing'))).toBe('Your round is in progress');
    expect(matchStatusText(withMe('done'))).toBe('Waiting for the other players');
    expect(matchStatusText(withMe('forfeit'))).toBe('You ran out of time');
    expect(matchStatusText({ ...base, status: 'cancelled' })).toBe('No players joined');
  });

  it('gives the result of a finished match', () => {
    const finished = (rank: number, score: number, ranks: number[]) =>
      ({ ...base, status: 'finished', me: { state: 'done', rank, score }, players: ranks.map((r) => ({ rank: r })) }) as unknown as MatchSummary;
    expect(matchStatusText(finished(1, 9, [1, 2]))).toBe('You won · 9 points');
    expect(matchStatusText(finished(1, 9, [1, 1, 3]))).toBe('Tied for 1st · 9 points');
    expect(matchStatusText(finished(2, 1, [1, 2]))).toBe('2nd · 1 point');
    expect(matchStatusText({ ...base, status: 'finished' })).toBe('Finished');
  });
});

describe('winnerText', () => {
  it('names the winner, or the tie', () => {
    expect(winnerText([player({ name: 'Ann', rank: 1 }), player({ name: 'Bob', rank: 2 })])).toBe('Ann wins');
    expect(winnerText([player({ name: 'Ann', rank: 2 }), player({ name: 'Bob', rank: 1, me: true })])).toBe('You win');
    expect(winnerText([player({ name: 'Ann', rank: 1 }), player({ name: 'Bob', rank: 1 })])).toBe('It\'s a tie');
    expect(winnerText([player({ name: 'Ann', rank: 1 }), player({ name: 'Bob', rank: 1, me: true }), player({ name: 'Cat', rank: 3 })])).toBe('Ann and You tie');
    expect(winnerText([])).toBe('Round finished');
  });
});

describe('results for the results view', () => {
  const round: Round = { id: 'r', letter: 'B', timerSeconds: 180, categories: [{ id: 'animal', text: 'An animal' }, { id: 'food', text: 'Something you eat' }] };

  it('turns pass and play results into rows, with names for shared answers', () => {
    let game = beginTurn(createPassAndPlay(round, ['Ann', 'Bob']));
    game = finishTurn(game, { animal: 'Bear', food: 'Bread' });
    game = finishTurn(beginTurn(game), { animal: 'Bat', food: 'bread' });
    const rows = resultPlayersFromPass(passAndPlayResults(game)!);
    expect(rows.map((r) => [r.name, r.score, r.rank])).toEqual([
      ['Ann', 1, 1],
      ['Bob', 1, 1],
    ]);
    expect(rows[0].answers[1]).toEqual({ text: 'Bread', status: 'duplicate', points: 0, sharedWith: ['Bob'] });
    expect(rows[1].answers[0]).toEqual({ text: 'Bat', status: 'unique', points: 1, sharedWith: [] });
  });

  it('turns match results into rows, calling the person holding the phone "you"', () => {
    const match = {
      results: {
        categories: round.categories,
        winners: [2],
        players: [
          { seat: 1, name: 'Ann', me: true, score: 0, rank: 2, forfeit: false, answers: [{ categoryId: 'animal', text: 'Bear', status: 'duplicate', points: 0, sharedWith: [2] }] },
          { seat: 2, name: 'Bob', me: false, score: 1, rank: 1, forfeit: false, answers: [{ categoryId: 'animal', text: 'bear', status: 'duplicate', points: 0, sharedWith: [1] }] },
        ],
      },
    } as unknown as MatchSummary;
    const rows = resultPlayersFromMatch(match);
    expect(rows.map((r) => [r.key, r.name, r.me, r.rank])).toEqual([
      ['seat-1', 'Ann', true, 2],
      ['seat-2', 'Bob', false, 1],
    ]);
    expect(rows[0].answers[0].sharedWith).toEqual(['Bob']);
    expect(rows[1].answers[0].sharedWith).toEqual(['you']);
    expect(resultPlayersFromMatch({} as MatchSummary)).toEqual([]);
  });
});
