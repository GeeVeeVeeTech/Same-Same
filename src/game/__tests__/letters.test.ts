import { ALPHABET, DEFAULT_EXCLUDED_LETTERS, availableLetters, pickLetter, toggleExcludedLetter } from '../letters';
import { seededRng } from '../rng';

describe('letters', () => {
  it('leaves out the hard letters by default', () => {
    const letters = availableLetters();
    expect(letters).toHaveLength(20);
    for (const hard of ['Q', 'U', 'V', 'X', 'Y', 'Z']) expect(letters).not.toContain(hard);
  });

  it('never picks an excluded letter', () => {
    const rng = seededRng(7);
    for (let i = 0; i < 500; i++) {
      expect(DEFAULT_EXCLUDED_LETTERS).not.toContain(pickLetter(DEFAULT_EXCLUDED_LETTERS, rng));
    }
  });

  it('respects a custom exclusion list, in any case', () => {
    const onlyQ = ALPHABET.filter((l) => l !== 'Q').map((l) => l.toLowerCase());
    expect(pickLetter(onlyQ, seededRng(1))).toBe('Q');
    expect(availableLetters([])).toHaveLength(26);
  });

  it('covers the first and last available letters', () => {
    expect(pickLetter([], () => 0)).toBe('A');
    expect(pickLetter([], () => 0.999999)).toBe('Z');
  });

  it('avoids the current letter on a re-roll', () => {
    const rng = seededRng(3);
    for (let i = 0; i < 100; i++) expect(pickLetter(DEFAULT_EXCLUDED_LETTERS, rng, 'B')).not.toBe('B');
    expect(pickLetter(ALPHABET.filter((l) => l !== 'B'), rng, 'B')).toBe('B');
  });

  it('throws when every letter is excluded', () => {
    expect(() => pickLetter(ALPHABET)).toThrow();
  });

  it('toggles exclusions and keeps at least one letter in play', () => {
    expect(toggleExcludedLetter(['Q'], 'q')).toEqual([]);
    expect(toggleExcludedLetter(['Q'], 'a')).toEqual(['A', 'Q']);
    const allButA = ALPHABET.filter((l) => l !== 'A');
    expect(toggleExcludedLetter(allButA, 'A')).toEqual(allButA);
  });
});
