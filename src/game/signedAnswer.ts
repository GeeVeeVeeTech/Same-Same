/**
 * Turning recognized signing into a game answer.
 *
 * Sign-Speak has no single-word or fingerspelling output mode. It often wraps
 * the answer in a phrase ("The car." for "car") or returns fingerspelling as
 * separate letters ("C-A-R"). Two things get a clean answer: a hint on the
 * request (recognitionHint) and cleanup of the returned text (cleanSignedAnswer).
 */

/** Scattergories-style answers are one word, or two at most. */
export const MAX_ANSWER_WORDS = 2;

/** Leading words that are never part of the answer. */
const FILLER = new Set(['the', 'a', 'an']);

/** Context sent with the clip to steer the recognizer toward a bare answer. */
export function recognitionHint(letter: string, category: string): string {
  return (
    `The signer is giving a one or two word answer in a word game. ` +
    `The answer starts with the letter ${letter.toUpperCase()} and fits the category "${category}". ` +
    `They may sign it or fingerspell it one letter at a time with the ASL manual alphabet. ` +
    `Output only the answer: one or two English words, with no articles, no punctuation and no other words.`
  );
}

function capitalize(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

/**
 * The answer inside recognized text, or '' when no one or two word answer can
 * be picked out. An empty result is a failed read: ask the player to sign again
 * rather than guess.
 *
 *   "Car."              -> "Car"
 *   "The car."          -> "Car"
 *   "C-A-R" / "c a r"   -> "Car"          (fingerspelling)
 *   "Polar bear"        -> "Polar Bear"
 *   "I see a bear" (B)  -> "Bear"         (the only word with the round letter)
 *   "It is very big"    -> ""             (failed read)
 */
export function cleanSignedAnswer(text: string, letter: string): string {
  // Keep letters, digits, spaces, hyphens and apostrophes. Everything else is punctuation.
  const plain = text
    .normalize('NFKC')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[^\p{L}\p{N}\s'-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!plain) return '';

  // Fingerspelling comes back as separate letters: join them into one word.
  const pieces = plain.split(/[\s-]+/).filter(Boolean);
  if (pieces.length >= 2 && pieces.every((p) => /^\p{L}$/u.test(p))) {
    return capitalize(pieces.join(''));
  }

  let words = plain.split(' ').map((w) => w.replace(/^['-]+|['-]+$/g, '')).filter(Boolean);
  // Drop leading articles, but never the whole answer.
  while (words.length > 1 && FILLER.has(words[0].toLowerCase())) words = words.slice(1);

  if (words.length <= MAX_ANSWER_WORDS) return words.map(capitalize).join(' ');

  // A longer phrase: usable only if exactly one word starts with the round letter.
  const first = letter.trim().charAt(0).toLowerCase();
  const matches = words.filter((w) => first !== '' && w.toLowerCase().startsWith(first) && !FILLER.has(w.toLowerCase()));
  return matches.length === 1 ? capitalize(matches[0]) : '';
}
