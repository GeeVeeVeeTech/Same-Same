import type { Round } from '@/game';

import { dailyAnswersFrom } from '../daily';

jest.mock('../api', () => ({ apiCall: jest.fn() }));

const round: Round = {
  id: 'daily-2026-12-23',
  letter: 'M',
  timerSeconds: 180,
  categories: [
    { id: 'fruit', text: 'A fruit' },
    { id: 'city', text: 'A city' },
    { id: 'animal', text: 'An animal' },
  ],
} as Round;

describe('dailyAnswersFrom', () => {
  it('sends every category in round order, blank when unanswered', () => {
    const sent = dailyAnswersFrom(round, { city: 'Madrid', fruit: 'Mango' }, { fruit: 'asl', city: 'keyboard' });
    expect(sent).toEqual([
      { categoryId: 'fruit', text: 'Mango', method: 'sign', firstTry: false },
      { categoryId: 'city', text: 'Madrid', method: 'typed', firstTry: false },
      { categoryId: 'animal', text: '', method: 'typed', firstTry: false },
    ]);
  });
});
