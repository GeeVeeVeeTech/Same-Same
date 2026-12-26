import { ALPHABET, checkAnswer, hintAnswerFor, type HintAnswers } from '@/game';

import { CATEGORY_BANK } from '../categoryBank';
import hints from '../hintAnswers.json';

const answers: HintAnswers = hints.answers;

describe('hint answers', () => {
  it('covers every category in the bank, and nothing else', () => {
    expect(Object.keys(answers).sort()).toEqual(CATEGORY_BANK.map((c) => c.id).sort());
  });

  it('has an entry for every letter of every category', () => {
    for (const category of CATEGORY_BANK) {
      expect(Object.keys(answers[category.id]).sort()).toEqual([...ALPHABET]);
    }
  });

  it('gives answers that start with their letter and fit an answer field', () => {
    const bad: string[] = [];
    for (const category of CATEGORY_BANK) {
      for (const letter of ALPHABET) {
        const answer = answers[category.id][letter];
        if (answer === null) continue;
        const ok =
          typeof answer === 'string' &&
          answer === answer.trim() &&
          answer.length <= 30 &&
          checkAnswer(answer, letter) === 'valid' &&
          !/^(a|an|the) /i.test(answer) &&
          hintAnswerFor(answers, category.id, letter) === answer;
        if (!ok) bad.push(`${category.id} ${letter}: ${String(answer)}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('has an answer for most letters that are dealt by default', () => {
    const common = ALPHABET.filter((l) => !['Q', 'U', 'V', 'X', 'Y', 'Z'].includes(l));
    const missing = CATEGORY_BANK.flatMap((c) => common.filter((l) => answers[c.id][l] === null).map((l) => `${c.id} ${l}`));
    // A few gaps are fine (the player is told and keeps the hint). Many would make hints feel broken.
    expect(missing.length).toBeLessThan(CATEGORY_BANK.length * common.length * 0.1);
  });
});
