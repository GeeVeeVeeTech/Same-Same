import {
  CONFIDENCE_FLOOR,
  belowConfidenceFloor,
  cleanSignedAnswer,
  judgeSignedAnswer,
  recognitionHint,
  rejectedReadDetail,
} from '../signedAnswer';

describe('cleanSignedAnswer (normalization)', () => {
  it.each([
    ['car', 'C', 'car'],
    ['Car.', 'C', 'car'],
    ['  CAR!  ', 'C', 'car'],
    ['The car.', 'C', 'car'],
    ['A banana', 'B', 'banana'],
    ['an apple', 'A', 'apple'],
    ['The the car', 'C', 'car'],
  ])('lowercases, strips punctuation and takes a single word out of %j', (text, letter, expected) => {
    expect(cleanSignedAnswer(text, letter)).toBe(expected);
  });

  it.each([
    ['Fish, fish, fish', 'F', 'fish'],
    ['FISH fish Fish.', 'F', 'fish'],
    ['The fish, fish!', 'F', 'fish'],
    ['Polar polar bear bear', 'P', 'polar bear'],
    ['Steak. Steak. Steak. Steak.', 'S', 'steak'],
  ])('collapses repeated words in %j', (text, letter, expected) => {
    expect(cleanSignedAnswer(text, letter)).toBe(expected);
  });

  it('collapses only words that repeat in a row', () => {
    expect(cleanSignedAnswer('bear polar bear', 'B')).toBe('');
    expect(cleanSignedAnswer('tick tock tick', 'T')).toBe('');
  });

  it.each([
    ['C-A-R', 'car'],
    ['c a r', 'car'],
    ['B. A. N. A. N. A.', 'banana'],
    ['C - A - R', 'car'],
    ['B-O-O-K', 'book'],
    ['e g g', 'egg'],
  ])('joins fingerspelled letters in %j, keeping doubled letters', (text, expected) => {
    expect(cleanSignedAnswer(text, expected[0])).toBe(expected);
  });

  it('keeps two-word answers, with or without a leading article', () => {
    expect(cleanSignedAnswer('polar bear', 'P')).toBe('polar bear');
    expect(cleanSignedAnswer('The Big Apple.', 'B')).toBe('big apple');
    expect(cleanSignedAnswer('ice-cream', 'I')).toBe('ice-cream');
    expect(cleanSignedAnswer("farmer's market", 'F')).toBe("farmer's market");
  });

  it('keeps a lone article when it is the whole answer', () => {
    expect(cleanSignedAnswer('A', 'A')).toBe('a');
  });

  it('does not change the word to fit the letter; judgeSignedAnswer checks the letter', () => {
    expect(cleanSignedAnswer('The car.', 'B')).toBe('car');
  });

  it('picks the one word with the round letter out of a longer phrase', () => {
    expect(cleanSignedAnswer('I see a bear', 'B')).toBe('bear');
    expect(cleanSignedAnswer('My answer is tiger.', 'T')).toBe('tiger');
  });

  it('treats anything else as a failed read', () => {
    expect(cleanSignedAnswer('', 'B')).toBe('');
    expect(cleanSignedAnswer(' ... ', 'B')).toBe('');
    expect(cleanSignedAnswer('It is very big', 'C')).toBe('');
    expect(cleanSignedAnswer('the big brown bear', 'B')).toBe('');
    expect(cleanSignedAnswer('one two three', '')).toBe('');
  });
});

describe('confidence floor', () => {
  it('defaults to 0.65', () => {
    expect(CONFIDENCE_FLOOR).toBe(0.65);
  });

  it('rejects scores under the floor and keeps the floor itself', () => {
    expect(belowConfidenceFloor(0.64)).toBe(true);
    expect(belowConfidenceFloor(0.65)).toBe(false);
    expect(belowConfidenceFloor(0.99)).toBe(false);
    expect(belowConfidenceFloor(0)).toBe(true);
  });

  it('does not treat a missing score as a low score', () => {
    expect(belowConfidenceFloor(undefined)).toBe(false);
    expect(belowConfidenceFloor(null)).toBe(false);
  });

  it('takes another floor', () => {
    expect(belowConfidenceFloor(0.7, 0.8)).toBe(true);
    expect(belowConfidenceFloor(0.7, 0.5)).toBe(false);
  });
});

describe('judgeSignedAnswer', () => {
  it('accepts a confident read that starts with the round letter', () => {
    expect(judgeSignedAnswer({ text: 'Steak', confidence: 0.9996 }, 'S')).toEqual({ kind: 'accepted', answer: 'steak' });
    expect(judgeSignedAnswer({ text: 'Fish, fish, fish', confidence: 0.8 }, 'f')).toEqual({ kind: 'accepted', answer: 'fish' });
    expect(judgeSignedAnswer({ text: 'B-E-A-R' }, 'B')).toEqual({ kind: 'accepted', answer: 'bear' });
  });

  it('rejects a read under the floor, even when the word would fit', () => {
    expect(judgeSignedAnswer({ text: 'Steak', confidence: 0.64 }, 'S')).toEqual({ kind: 'low-confidence' });
    expect(judgeSignedAnswer({ text: 'Steak', confidence: 0.7 }, 'S', 0.75)).toEqual({ kind: 'low-confidence' });
  });

  it('rejects a clear read with the wrong first letter', () => {
    expect(judgeSignedAnswer({ text: 'Line', confidence: 0.9999 }, 'S')).toEqual({ kind: 'wrong-letter', answer: 'line' });
  });

  it('rejects text with no one or two word answer in it, and empty text', () => {
    expect(judgeSignedAnswer({ text: 'The soap is slow.', confidence: 0.89 }, 'B')).toEqual({ kind: 'unreadable' });
    expect(judgeSignedAnswer({ text: '', confidence: 0.99 }, 'B')).toEqual({ kind: 'unreadable' });
    expect(judgeSignedAnswer({ text: '  ' }, 'B')).toEqual({ kind: 'unreadable' });
  });

  it('finds the round-letter word in a confident longer phrase', () => {
    expect(judgeSignedAnswer({ text: 'The soap is slow.', confidence: 0.89 }, 'I')).toEqual({ kind: 'accepted', answer: 'is' });
  });

  it('explains a wrong letter and otherwise just offers the two choices', () => {
    expect(rejectedReadDetail({ kind: 'wrong-letter', answer: 'line' }, 's')).toBe(
      'That looked like "line", which does not start with S. Try again, or type your answer.',
    );
    expect(rejectedReadDetail({ kind: 'low-confidence' }, 'S')).toBe('Try again, or type your answer.');
    expect(rejectedReadDetail({ kind: 'unreadable' }, 'S')).toBe('Try again, or type your answer.');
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
