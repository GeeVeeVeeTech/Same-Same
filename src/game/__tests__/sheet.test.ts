import { checkSheet, scoreSolo, sheetStatus, type Round } from '..';

const round: Round = {
  id: 'r',
  letter: 'B',
  timerSeconds: 180,
  categories: ['animals', 'foods', 'cities', 'movie-titles'].map((id) => ({ id, text: id })),
};

describe('checkSheet', () => {
  it('counts the same answer once, for the first category', () => {
    const answers = { cities: 'Bear', animals: 'bear', foods: 'Bread' };
    expect(checkSheet(round, answers)).toEqual([{ status: 'valid' }, { status: 'valid' }, { status: 'repeated', repeatOf: 0 }, { status: 'empty' }]);
    expect(sheetStatus(round, answers, 'cities')).toBe('repeated');
    expect(scoreSolo(round, answers).total).toBe(2);
  });

  it('gives one point for one word in every category', () => {
    const all = Object.fromEntries(round.categories.map((c) => [c.id, 'bear']));
    expect(scoreSolo(round, all).total).toBe(1);
  });

  it('sees through case, punctuation and a leading article', () => {
    expect(checkSheet(round, { animals: 'big bear', 'movie-titles': 'The Big-Bear!' })[3]).toEqual({ status: 'repeated', repeatOf: 0 });
  });

  it('treats similar words as different answers', () => {
    expect(scoreSolo(round, { animals: 'bear', foods: 'bears', cities: 'bear cub' }).total).toBe(3);
  });

  it('does not call wrong or blank answers repeated', () => {
    expect(checkSheet(round, { animals: 'cat', foods: 'cat' }).map((c) => c.status)).toEqual(['wrong-letter', 'wrong-letter', 'empty', 'empty']);
  });
});
