import {
  blankMatchAnswers,
  MATCH_MODE_SEATS,
  isMatchMode,
  matchModeFor,
  matchAnswersFromSheet,
  rankMatch,
  sanitizeMatchAnswers,
  scoreMatch,
  type Round,
} from '..';

// These tests are about other rules, and their answers are made-up words. The word check has its own tests (words.test.ts).
jest.mock('@/game/words', () => ({ ...jest.requireActual('@/game/words'), isMadeOfKnownWords: () => true }));

const round: Round = {
  id: 'r',
  letter: 'B',
  timerSeconds: 180,
  categories: [
    { id: 'animal', text: 'An animal' },
    { id: 'food', text: 'Something you eat' },
    { id: 'home', text: 'Something in a home' },
  ],
};

const sheet = (playerId: string, answers: Record<string, string>) => ({ playerId, answers: matchAnswersFromSheet(round, answers) });

describe('match modes', () => {
  it('has two: 1v1 with two seats and group with four', () => {
    expect(MATCH_MODE_SEATS).toEqual({ '1v1': 2, group: 4 });
    expect(['1v1', 'group'].every(isMatchMode)).toBe(true);
    expect(['2v2', 'GROUP', 2, null, undefined].some(isMatchMode)).toBe(false);
    expect([2, 3, 4].map(matchModeFor)).toEqual(['1v1', 'group', 'group']);
  });
});

describe('matchAnswersFromSheet', () => {
  it('gives one answer per category in round order, blank where there is none', () => {
    const answers = matchAnswersFromSheet(round, { food: '  Banana   bread ', other: 'Bus' });
    expect(answers).toEqual([
      { categoryId: 'animal', text: '', key: '', accepted: false },
      { categoryId: 'food', text: 'Banana bread', key: 'banana bread', accepted: true },
      { categoryId: 'home', text: '', key: '', accepted: false },
    ]);
  });

  it('does not accept an answer with the wrong letter, and gives it no key', () => {
    expect(matchAnswersFromSheet(round, { animal: 'Cat' })[0]).toEqual({ categoryId: 'animal', text: 'Cat', key: '', accepted: false });
  });

  it('cuts very long answers', () => {
    expect(matchAnswersFromSheet(round, { animal: `B${'a'.repeat(200)}` })[0].text).toHaveLength(60);
  });

  it('blankMatchAnswers is a sheet of blanks', () => {
    expect(blankMatchAnswers(round).every((a) => a.text === '' && !a.accepted)).toBe(true);
    expect(blankMatchAnswers(round)).toHaveLength(3);
  });
});

describe('sanitizeMatchAnswers', () => {
  it('reads a list of answers and decides accepted itself', () => {
    const answers = sanitizeMatchAnswers(round, [
      { categoryId: 'food', text: 'Bread', accepted: false, key: 'x' },
      { categoryId: 'animal', text: 'Cat', accepted: true },
    ]);
    expect(answers).toEqual([
      { categoryId: 'animal', text: 'Cat', key: '', accepted: false },
      { categoryId: 'food', text: 'Bread', key: 'bread', accepted: true },
      { categoryId: 'home', text: '', key: '', accepted: false },
    ]);
  });

  it('drops unknown categories and keeps the first answer for a repeated category', () => {
    const answers = sanitizeMatchAnswers(round, [
      { categoryId: 'nope', text: 'Bat' },
      { categoryId: 'animal', text: 'Bat' },
      { categoryId: 'animal', text: 'Bear' },
    ]);
    expect(answers?.map((a) => a.text)).toEqual(['Bat', '', '']);
  });

  it('returns null for anything that is not a list of answers', () => {
    expect(sanitizeMatchAnswers(round, null)).toBeNull();
    expect(sanitizeMatchAnswers(round, { animal: 'Bat' })).toBeNull();
    expect(sanitizeMatchAnswers(round, ['Bat'])).toBeNull();
    expect(sanitizeMatchAnswers(round, [{ categoryId: 'animal', text: 5 }])).toBeNull();
    expect(sanitizeMatchAnswers(round, Array.from({ length: 7 }, () => ({ categoryId: 'animal', text: 'Bat' })))).toBeNull();
  });
});

describe('scoreMatch', () => {
  it('gives a point for an answer nobody else gave, and none for one two players gave', () => {
    const results = scoreMatch(round, [
      sheet('ann', { animal: 'Bear', food: 'Bread', home: 'Bed' }),
      sheet('bob', { animal: 'Bat', food: 'bread', home: 'Bath' }),
    ]);
    expect(results.map((r) => [r.playerId, r.score])).toEqual([
      ['ann', 2],
      ['bob', 2],
    ]);
    expect(results[0].answers[1]).toEqual({ categoryId: 'food', text: 'Bread', status: 'duplicate', points: 0, sharedWith: ['bob'] });
    expect(results[1].answers[1]).toEqual({ categoryId: 'food', text: 'bread', status: 'duplicate', points: 0, sharedWith: ['ann'] });
    expect(results[0].answers[0]).toEqual({ categoryId: 'animal', text: 'Bear', status: 'unique', points: 1, sharedWith: [] });
  });

  it('treats answers that differ only in case, accents, spacing or punctuation as the same', () => {
    const results = scoreMatch(round, [sheet('ann', { food: 'Bánh-mì' }), sheet('bob', { food: 'banh  mi!' })]);
    expect(results.map((r) => r.answers[1].status)).toEqual(['duplicate', 'duplicate']);
  });

  it('counts an answer once per player, and the repeat cancels nobody', () => {
    const [ann, bob] = scoreMatch(round, [sheet('ann', { animal: 'Bass', food: 'the bass' }), sheet('bob', { food: 'Bass', home: 'Cat' })]);
    expect(ann.score).toBe(1);
    expect(ann.answers[1]).toEqual({ categoryId: 'food', text: 'the bass', status: 'rejected', points: 0, sharedWith: [], repeated: true });
    expect(bob.score).toBe(1);
    expect(bob.answers[2].repeated).toBeUndefined();
  });

  it('only compares answers within the same category', () => {
    const results = scoreMatch(round, [sheet('ann', { animal: 'Bass' }), sheet('bob', { food: 'Bass' })]);
    expect(results.map((r) => r.score)).toEqual([1, 1]);
  });

  it('cancels for everyone who gave the answer, and not for the player who did not', () => {
    const results = scoreMatch(round, [
      sheet('ann', { animal: 'Bear' }),
      sheet('bob', { animal: 'Bear' }),
      sheet('cat', { animal: 'Bear' }),
      sheet('dan', { animal: 'Bison' }),
    ]);
    expect(results.map((r) => r.score)).toEqual([0, 0, 0, 1]);
    expect(results[0].answers[0].sharedWith).toEqual(['bob', 'cat']);
  });

  it('scores blank and wrong-letter answers 0 without cancelling anything', () => {
    const results = scoreMatch(round, [sheet('ann', { animal: 'Cat', food: '' }), sheet('bob', { animal: 'Cat', food: 'Bread' })]);
    expect(results[0].answers.map((a) => a.status)).toEqual(['rejected', 'blank', 'blank']);
    expect(results[1].answers.map((a) => a.status)).toEqual(['rejected', 'unique', 'blank']);
    expect(results.map((r) => r.score)).toEqual([0, 1]);
  });

  it('scores a player with no answers 0', () => {
    const results = scoreMatch(round, [sheet('ann', { animal: 'Bear' }), { playerId: 'bob', answers: blankMatchAnswers(round) }]);
    expect(results.map((r) => r.score)).toEqual([1, 0]);
  });
});

describe('rankMatch', () => {
  it('ranks best first, and equal scores share a rank', () => {
    const ranks = rankMatch([
      { playerId: 'ann', score: 3 },
      { playerId: 'bob', score: 5 },
      { playerId: 'cat', score: 5 },
      { playerId: 'dan', score: 1 },
    ]);
    expect(ranks).toEqual([
      { playerId: 'bob', score: 5, rank: 1 },
      { playerId: 'cat', score: 5, rank: 1 },
      { playerId: 'ann', score: 3, rank: 3 },
      { playerId: 'dan', score: 1, rank: 4 },
    ]);
  });

  it('handles no players', () => {
    expect(rankMatch([])).toEqual([]);
  });
});
