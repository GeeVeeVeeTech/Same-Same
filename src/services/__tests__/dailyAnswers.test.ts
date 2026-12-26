import { EMPTY_ANSWER_LOG, recordAnswer, recordSignMiss, type AnswerLog, type AnswerSheet, type AnswerSource, type Round } from '@/game';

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

/** Plays answers in the order given and returns the sheet and the log. */
function play(...moves: ([string, string, AnswerSource] | ['miss', string])[]): { answers: AnswerSheet; log: AnswerLog } {
  let log = EMPTY_ANSWER_LOG;
  const answers: AnswerSheet = {};
  for (const move of moves) {
    if (move[0] === 'miss') {
      log = recordSignMiss(log, move[1]);
    } else {
      answers[move[0]] = move[1];
      log = recordAnswer(log, move[0], move[1], move[2] as AnswerSource);
    }
  }
  return { answers, log };
}

describe('dailyAnswersFrom', () => {
  it('sends answers in the order they were given, then the blank categories', () => {
    const { answers, log } = play(['city', 'Madrid', 'typed'], ['fruit', 'Mango', 'sign']);
    expect(dailyAnswersFrom(round, answers, log)).toEqual([
      { categoryId: 'city', text: 'Madrid', method: 'typed', firstTry: false },
      { categoryId: 'fruit', text: 'Mango', method: 'sign', firstTry: true },
      { categoryId: 'animal', text: '', method: 'typed', firstTry: false },
    ]);
  });

  it('does not mark a signed answer first-try after a rejected read', () => {
    const { answers, log } = play(['miss', 'fruit'], ['fruit', 'Mango', 'sign']);
    expect(dailyAnswersFrom(round, answers, log)[0]).toEqual({ categoryId: 'fruit', text: 'Mango', method: 'sign', firstTry: false });
  });

  it('does not mark a signed answer with the wrong letter first-try', () => {
    const { answers, log } = play(['fruit', 'Apple', 'sign']);
    expect(dailyAnswersFrom(round, answers, log)[0]).toMatchObject({ method: 'sign', firstTry: false });
  });

  it('sends a signed answer that was typed over as typed', () => {
    const { answers, log } = play(['fruit', 'Mango', 'sign'], ['fruit', 'Melon', 'typed']);
    expect(dailyAnswersFrom(round, answers, log)[0]).toEqual({ categoryId: 'fruit', text: 'Melon', method: 'typed', firstTry: false });
  });
});
