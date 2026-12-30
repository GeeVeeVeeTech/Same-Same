/**
 * Is an answer made of real words?
 *
 * The words the game knows are packed into a Bloom filter (src/data/wordFilter.json,
 * made by scripts/make-word-filter.mjs): English words, names, places, brands. A
 * filter never says no to a word it holds. It says yes to about 1 made-up word
 * in 120, which is the price of keeping some 415,000 words in about 700 KB.
 *
 * The app and the server read the same file, so they always agree.
 */
import filter from '../data/wordFilter.json';

/**
 * Categories where any answer that starts with the letter is taken: their
 * answers are names and titles, which no word list can hold.
 */
export const ANY_WORD_CATEGORY_IDS: readonly string[] = ['famous-people', 'movie-titles', 'tv-shows', 'book-titles'];

const BASE64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Not atob: that is missing on some of the engines this runs on. */
function decodeBase64(text: string): Uint8Array {
  const values = new Uint8Array(128);
  for (let i = 0; i < BASE64.length; i++) values[BASE64.charCodeAt(i)] = i;
  const padding = text.endsWith('==') ? 2 : text.endsWith('=') ? 1 : 0;
  const out = new Uint8Array((text.length / 4) * 3 - padding);
  let at = 0;
  for (let i = 0; i < text.length; i += 4) {
    const chunk =
      (values[text.charCodeAt(i)] << 18) |
      (values[text.charCodeAt(i + 1)] << 12) |
      (values[text.charCodeAt(i + 2)] << 6) |
      values[text.charCodeAt(i + 3)];
    if (at < out.length) out[at++] = chunk >>> 16;
    if (at < out.length) out[at++] = (chunk >>> 8) & 255;
    if (at < out.length) out[at++] = chunk & 255;
  }
  return out;
}

let bits: Uint8Array | null = null;

// The same two hashes as scripts/make-word-filter.mjs.
function hash(word: string, seed: number): number {
  let h = seed;
  for (let i = 0; i < word.length; i++) h = Math.imul(h ^ word.charCodeAt(i), 16777619);
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/** One word, already lowercase with no accents: letters and digits only. */
export function isKnownWord(word: string): boolean {
  // A single letter ("X-ray", "Vitamin C") and a number ("7 Up") are taken as they are.
  if (word.length <= 1 || /^\d+$/.test(word)) return true;
  bits ??= decodeBase64(filter.data);
  const mask = 2 ** filter.bits - 1;
  const a = hash(word, 0x811c9dc5);
  const b = hash(word, 0x9747b28c) | 1;
  for (let i = 0; i < filter.hashes; i++) {
    const bit = (a + Math.imul(i, b)) & mask;
    if ((bits[bit >>> 3] & (1 << (bit & 7))) === 0) return false;
  }
  return true;
}

/**
 * Every word of an answer is a known one. `normalized` is the answer in its
 * comparison form (normalizeAnswer): lowercase, no accents. Apostrophes are
 * dropped ("don't" is "dont") and anything else that is not a letter or a
 * digit ends a word ("ice-cream" is "ice" and "cream").
 */
export function isMadeOfKnownWords(normalized: string): boolean {
  const words = normalized.replace(/['\u2019]/g, '').split(/[^a-z0-9]+/).filter(Boolean);
  return words.length > 0 && words.every(isKnownWord);
}
