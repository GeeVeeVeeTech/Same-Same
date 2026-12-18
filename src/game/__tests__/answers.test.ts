import { checkAnswer, cleanAnswer, isValidAnswer, normalizeAnswer } from '../answers';

describe('answers', () => {
  it('cleans whitespace but keeps casing', () => {
    expect(cleanAnswer('  Big   Ben \n')).toBe('Big Ben');
  });

  it('normalizes case, whitespace and accents', () => {
    expect(normalizeAnswer('  BANANA  split ')).toBe('banana split');
    expect(normalizeAnswer('Éclair')).toBe('eclair');
  });

  it('accepts answers that start with the round letter, in any case', () => {
    expect(isValidAnswer('banana', 'B')).toBe(true);
    expect(isValidAnswer('Banana', 'b')).toBe(true);
    expect(isValidAnswer('   banana', 'B')).toBe(true);
    expect(isValidAnswer('Éclair', 'E')).toBe(true);
  });

  it('rejects other letters and empty answers', () => {
    expect(checkAnswer('apple', 'B')).toBe('wrong-letter');
    expect(checkAnswer('', 'B')).toBe('empty');
    expect(checkAnswer('   ', 'B')).toBe('empty');
    expect(checkAnswer('banana', '')).toBe('wrong-letter');
  });
});
