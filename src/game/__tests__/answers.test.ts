import { checkAnswer, cleanAnswer, normalizeAnswer } from '../answers';

describe('answers', () => {
  it('cleans whitespace but keeps casing', () => {
    expect(cleanAnswer('  Big   Ben \n')).toBe('Big Ben');
  });

  it('normalizes case, whitespace and accents', () => {
    expect(normalizeAnswer('  BANANA  split ')).toBe('banana split');
    expect(normalizeAnswer('Éclair')).toBe('eclair');
  });

  it('accepts answers that start with the round letter, in any case', () => {
    expect(checkAnswer('banana', 'B')).toBe('valid');
    expect(checkAnswer('Banana', 'b')).toBe('valid');
    expect(checkAnswer('   banana', 'B')).toBe('valid');
    expect(checkAnswer('Éclair', 'E')).toBe('valid');
  });

  it('does not count a, an or the as the first word', () => {
    expect(checkAnswer('The Hobbit', 'H', 'movie-titles')).toBe('valid');
    expect(checkAnswer('The Hobbit', 'T', 'movie-titles')).toBe('wrong-letter');
    expect(checkAnswer('an apple', 'A')).toBe('valid');
    expect(checkAnswer('a banana', 'A')).toBe('wrong-letter');
    // Only a whole word is an article.
    expect(checkAnswer('Theater', 'T')).toBe('valid');
    expect(checkAnswer('Ant', 'A')).toBe('valid');
  });

  it('rejects other letters and empty answers', () => {
    expect(checkAnswer('apple', 'B')).toBe('wrong-letter');
    expect(checkAnswer('', 'B')).toBe('empty');
    expect(checkAnswer('   ', 'B')).toBe('empty');
    expect(checkAnswer('banana', '')).toBe('wrong-letter');
  });
});
