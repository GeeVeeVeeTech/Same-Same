import { cleanSignedAnswer, recognitionHint } from '../signedAnswer';

describe('cleanSignedAnswer', () => {
  it.each([
    ['car', 'C', 'Car'],
    ['Car.', 'C', 'Car'],
    ['  CAR!  ', 'C', 'Car'],
    ['The car.', 'C', 'Car'],
    ['A banana', 'B', 'Banana'],
    ['an apple', 'A', 'Apple'],
    ['The the car', 'C', 'Car'],
  ])('takes a single word out of %j', (text, letter, expected) => {
    expect(cleanSignedAnswer(text, letter)).toBe(expected);
  });

  it.each([
    ['C-A-R', 'Car'],
    ['c a r', 'Car'],
    ['B. A. N. A. N. A.', 'Banana'],
    ['C - A - R', 'Car'],
  ])('joins fingerspelled letters in %j', (text, expected) => {
    expect(cleanSignedAnswer(text, expected[0])).toBe(expected);
  });

  it('keeps two-word answers, with or without a leading article', () => {
    expect(cleanSignedAnswer('polar bear', 'P')).toBe('Polar Bear');
    expect(cleanSignedAnswer('The Big Apple.', 'B')).toBe('Big Apple');
    expect(cleanSignedAnswer('ice-cream', 'I')).toBe('Ice-cream');
    expect(cleanSignedAnswer("farmer's market", 'F')).toBe("Farmer's Market");
  });

  it('keeps a lone article when it is the whole answer', () => {
    expect(cleanSignedAnswer('A', 'A')).toBe('A');
  });

  it('does not fix answers with the wrong letter; scoring handles those', () => {
    expect(cleanSignedAnswer('The car.', 'B')).toBe('Car');
  });

  it('picks the one word with the round letter out of a longer phrase', () => {
    expect(cleanSignedAnswer('I see a bear', 'B')).toBe('Bear');
    expect(cleanSignedAnswer('My answer is tiger.', 'T')).toBe('Tiger');
  });

  it('treats anything else as a failed read', () => {
    expect(cleanSignedAnswer('', 'B')).toBe('');
    expect(cleanSignedAnswer(' ... ', 'B')).toBe('');
    expect(cleanSignedAnswer('It is very big', 'C')).toBe('');
    expect(cleanSignedAnswer('the big brown bear', 'B')).toBe('');
    expect(cleanSignedAnswer('one two three', '')).toBe('');
  });
});

describe('recognitionHint', () => {
  it('names the letter and category and asks for a bare answer', () => {
    const hint = recognitionHint('b', 'Animals');
    expect(hint).toContain('letter B');
    expect(hint).toContain('"Animals"');
    expect(hint).toMatch(/one or two English words/);
    expect(hint).toMatch(/fingerspell/);
  });
});
