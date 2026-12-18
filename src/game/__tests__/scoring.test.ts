import { basicScorer, scoreSolo, type Scorer } from '../scoring';
import type { Round } from '../types';

const round: Round = {
  id: 'r1',
  letter: 'B',
  timerSeconds: 180,
  categories: [
    { id: 'animals', text: 'Animals' },
    { id: 'foods', text: 'Foods' },
    { id: 'cities', text: 'Cities' },
  ],
};

describe('basicScorer', () => {
  it('gives one point per valid answer', () => {
    const score = scoreSolo(round, { animals: ' bear ', foods: 'apple', cities: '' });
    expect(score.total).toBe(1);
    expect(score.answers.map((a) => a.status)).toEqual(['valid', 'wrong-letter', 'empty']);
    expect(score.answers[0]).toMatchObject({ answer: 'bear', normalized: 'bear', points: 1 });
  });

  it('treats missing categories as empty', () => {
    expect(scoreSolo(round, {}).total).toBe(0);
  });

  it('scores several players independently and reports the maximum', () => {
    const result = basicScorer.scoreRound(round, [
      { playerId: 'a', answers: { animals: 'Bear', foods: 'Bread', cities: 'Boston' } },
      { playerId: 'b', answers: { animals: 'bear' } },
    ]);
    expect(result.maxPoints).toBe(3);
    expect(result.players.map((p) => [p.playerId, p.total])).toEqual([['a', 3], ['b', 1]]);
  });

  it('lets another Scorer add rules such as duplicate cancellation', () => {
    const noDuplicates: Scorer = {
      id: 'no-duplicates',
      scoreRound(r, submissions) {
        const base = basicScorer.scoreRound(r, submissions);
        const players = base.players.map((p) => {
          const answers = p.answers.map((a) => {
            const shared = base.players.some(
              (o) => o.playerId !== p.playerId && o.answers.some((x) => x.categoryId === a.categoryId && x.status === 'valid' && x.normalized === a.normalized),
            );
            return a.status === 'valid' && shared ? { ...a, status: 'duplicate' as const, points: 0 } : a;
          });
          return { ...p, answers, total: answers.reduce((s, a) => s + a.points, 0) };
        });
        return { ...base, players };
      },
    };
    const result = noDuplicates.scoreRound(round, [
      { playerId: 'a', answers: { animals: 'Bear', foods: 'Bread' } },
      { playerId: 'b', answers: { animals: ' bear', foods: 'Bagel' } },
    ]);
    expect(result.players.map((p) => p.total)).toEqual([1, 1]);
  });
});
