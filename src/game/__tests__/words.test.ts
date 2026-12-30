import { CATEGORY_BANK } from '@/data/categoryBank';
import hints from '@/data/hintAnswers.json';

import { checkAnswer } from '../answers';
import { ANY_WORD_CATEGORY_IDS, isKnownWord, isMadeOfKnownWords } from '../words';

describe('the word check', () => {
  it('knows everyday words, places, names and brands', () => {
    const known = ['banana', 'taco', 'yogurt', 'lasagna', 'smartphone', 'chicago', 'amsterdam', 'zimbabwe', 'swahili', 'raymond', 'netflix', 'lego', 'wifi'];
    expect(known.filter((w) => !isKnownWord(w))).toEqual([]);
  });

  it('does not know made-up words', () => {
    const madeUp = ['blorf', 'nsame', 'flurbing', 'asdfgh', 'bxqzt', 'nann', 'zzyzzq', 'mibblewop', 'trelkin', 'quozzle'];
    expect(madeUp.filter(isKnownWord)).toEqual([]);
  });

  it('lets very few random strings through', () => {
    let seed = 12345;
    const next = () => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 2 ** 32;
    const random = Array.from({ length: 5000 }, () => Array.from({ length: 9 }, () => String.fromCharCode(97 + Math.floor(next() * 26))).join(''));
    // The filter is built to pass about 1 in 120. Well under 1 in 40 leaves room for chance.
    expect(random.filter(isKnownWord).length).toBeLessThan(125);
  });

  it('checks every word of an answer', () => {
    expect(isMadeOfKnownWords('ice cream')).toBe(true);
    expect(isMadeOfKnownWords('ice-cream')).toBe(true);
    expect(isMadeOfKnownWords("farmer's market")).toBe(true);
    expect(isMadeOfKnownWords("don't")).toBe(true);
    expect(isMadeOfKnownWords('new york')).toBe(true);
    expect(isMadeOfKnownWords('ice blorf')).toBe(false);
    expect(isMadeOfKnownWords('!!!')).toBe(false);
  });

  it('takes single letters and numbers as they are', () => {
    expect(isMadeOfKnownWords('x-ray fish')).toBe(true);
    expect(isMadeOfKnownWords('vitamin c')).toBe(true);
    expect(isMadeOfKnownWords('7 up')).toBe(true);
  });
});

describe('checkAnswer with the word check', () => {
  it('refuses a made-up word that starts with the letter', () => {
    expect(checkAnswer('Blorf', 'B', 'animals')).toBe('not-a-word');
    expect(checkAnswer('Blorf', 'B')).toBe('not-a-word');
    expect(checkAnswer('Bear', 'B', 'animals')).toBe('valid');
  });

  it('judges the letter first', () => {
    expect(checkAnswer('Zlorf', 'B', 'animals')).toBe('wrong-letter');
  });

  it('accepts accents and capitals', () => {
    expect(checkAnswer('Crème Brûlée', 'C', 'desserts')).toBe('valid');
    expect(checkAnswer('NEW YORK', 'N', 'cities')).toBe('valid');
  });

  it('takes any answer in the categories of names and titles', () => {
    expect(checkAnswer('Blorf Quozzle', 'B', 'famous-people')).toBe('valid');
    expect(checkAnswer('Blorf', 'B', 'movie-titles')).toBe('valid');
    expect(checkAnswer('Blorf', 'B', 'animals')).toBe('not-a-word');
    expect(checkAnswer('Zendaya', 'B', 'famous-people')).toBe('wrong-letter');
  });

  it('names categories that are in the bank', () => {
    const ids = CATEGORY_BANK.map((c) => c.id);
    expect(ANY_WORD_CATEGORY_IDS.filter((id) => !ids.includes(id))).toEqual([]);
  });

  it('accepts every hint answer', () => {
    const refused: string[] = [];
    for (const [categoryId, byLetter] of Object.entries(hints.answers as Record<string, Record<string, string | null>>)) {
      for (const [letter, answer] of Object.entries(byLetter)) {
        if (answer && checkAnswer(answer, letter, categoryId) !== 'valid') refused.push(`${categoryId} ${letter}: ${answer}`);
      }
    }
    expect(refused).toEqual([]);
  });
});
