/**
 * Turning recognized signing into a game answer.
 *
 * Sign-Speak has no single-word or fingerspelling output mode. It often wraps
 * the answer in a phrase ("The car." for "car") or returns fingerspelling as
 * separate letters ("C-A-R"). Two things get a clean answer: a hint on the
 * request (recognitionHint) and cleanup of the returned text (cleanSignedAnswer).
 */

import { checkAnswer } from './answers';

/**
 * Recognition confidence floor (Sign-Speak's 0..1 score on the final text).
 * A read below it is not used: the player is asked to sign again or type.
 * Sign-Speak documents no recommended value; tune this against real play.
 */
export const CONFIDENCE_FLOOR = 0.65;

/** Answers are one word, or two at most. */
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

/** "Fish fish fish" -> "fish": a sign held or repeated comes back as the same word several times. */
function collapseRepeats(words: string[]): string[] {
  return words.filter((word, i) => i === 0 || word !== words[i - 1]);
}

/**
 * The answer inside recognized text, or '' when no one or two word answer can
 * be picked out. An empty result is a failed read: ask the player to sign again
 * rather than guess.
 *
 * The result is normalized: lowercase, no punctuation, repeated words collapsed.
 *
 *   "Car."              -> "car"
 *   "The car."          -> "car"
 *   "Fish, fish, fish"  -> "fish"         (a repeated word counts once)
 *   "C-A-R" / "c a r"   -> "car"          (fingerspelling)
 *   "Polar bear"        -> "polar bear"
 *   "I see a bear" (B)  -> "bear"         (the only word with the round letter)
 *   "It is very big"    -> ""             (failed read)
 */
export function cleanSignedAnswer(text: string, letter: string): string {
  // Keep letters, digits, spaces, hyphens and apostrophes. Everything else is punctuation.
  const plain = text
    .normalize('NFKC')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[^\p{L}\p{N}\s'-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  if (!plain) return '';

  // Fingerspelling comes back as separate letters: join them into one word.
  const pieces = plain.split(/[\s-]+/).filter(Boolean);
  if (pieces.length >= 2 && pieces.every((p) => /^\p{L}$/u.test(p))) {
    return pieces.join('');
  }

  // Not fingerspelling, so a word said twice in a row is one word. (Letters are never
  // collapsed: "b o o k" must stay "book".)
  let words = collapseRepeats(plain.split(' ').map((w) => w.replace(/^['-]+|['-]+$/g, '')).filter(Boolean));
  // Drop leading articles, but never the whole answer.
  while (words.length > 1 && FILLER.has(words[0])) words = words.slice(1);

  if (words.length <= MAX_ANSWER_WORDS) return words.join(' ');

  // A longer phrase: usable only if exactly one word starts with the round letter.
  const first = letter.trim().charAt(0).toLowerCase();
  const matches = words.filter((w) => first !== '' && w.startsWith(first) && !FILLER.has(w));
  return matches.length === 1 ? matches[0] : '';
}

/** True when the recognizer gave a score and it is under the floor. No score is not a low score. */
export function belowConfidenceFloor(confidence: number | null | undefined, floor = CONFIDENCE_FLOOR): boolean {
  return typeof confidence === 'number' && confidence < floor;
}

export type SignedAnswerVerdict =
  /** Use it: normalized, and it starts with the round letter. */
  | { kind: 'accepted'; answer: string }
  /** The recognizer was not sure enough. Nothing is used. */
  | { kind: 'low-confidence' }
  /** Nothing was recognized, or no one or two word answer could be picked out. */
  | { kind: 'unreadable' }
  /** A clear read, but not a word for this round. */
  | { kind: 'wrong-letter'; answer: string };

/**
 * What to do with the final text of one signing attempt. In order: the
 * confidence floor, normalization (cleanSignedAnswer), then the round letter.
 * Only 'accepted' becomes an answer; the rest ask the player to sign again or type.
 */
export function judgeSignedAnswer(
  result: { text: string; confidence?: number | null },
  letter: string,
  floor = CONFIDENCE_FLOOR,
): SignedAnswerVerdict {
  if (!result.text.trim()) return { kind: 'unreadable' };
  if (belowConfidenceFloor(result.confidence, floor)) return { kind: 'low-confidence' };
  const answer = cleanSignedAnswer(result.text, letter);
  if (!answer) return { kind: 'unreadable' };
  // Only the letter is judged here. Whether it is a real word shows on the category's row, as for a typed answer.
  return checkAnswer(answer, letter) === 'wrong-letter' ? { kind: 'wrong-letter', answer } : { kind: 'accepted', answer };
}

/** Shown with every rejected read. The buttons under it are Try again and Type instead. */
export const DIDNT_CATCH_THAT = "Didn't catch that";

/** One line of detail under DIDNT_CATCH_THAT. */
export function rejectedReadDetail(verdict: Exclude<SignedAnswerVerdict, { kind: 'accepted' }>, letter: string): string {
  if (verdict.kind === 'wrong-letter') {
    return `That looked like "${verdict.answer}", which does not start with ${letter.toUpperCase()}. Try again, or type your answer.`;
  }
  return 'Try again, or type your answer.';
}
