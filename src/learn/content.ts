import type { Category } from '@/game';

/**
 * The words of Learn mode. Pictures are in assets/learn (placeholders for
 * now); the screens are in app/learn.tsx.
 */

export interface LearnPage {
  id: 'how-to-play' | 'signing' | 'fingerspelling';
  title: string;
  /** Short paragraphs, shown in order. */
  body: string[];
  /** Bulleted tips under the paragraphs. */
  tips: string[];
}

export const LEARN_PAGES: readonly LearnPage[] = [
  {
    id: 'how-to-play',
    title: 'How to play',
    body: [
      'Each round has one letter and a list of categories.',
      'Give one answer for each category. Every answer must start with the round letter.',
    ],
    tips: [
      'Answers are one or two words.',
      'The timer shows how long is left. Marley warns you when time is short.',
      'Type an answer, or sign it in ASL. You can switch for each category.',
    ],
  },
  {
    id: 'signing',
    title: 'Signing to the camera',
    body: [
      'Choose Sign on a category, then Sign answer. The camera opens and the timer pauses while you sign.',
      'Start when the frame turns red and says Live. When you stop signing, your answer is read and filled in.',
    ],
    tips: [
      'Prop the phone up so both hands are free.',
      'Keep your hands and face in the picture, with light in front of you.',
      'If the answer is not clear you will see "Didn\'t catch that". Try again, or type it instead.',
      'Video goes to Sign-Speak to be recognized. The app does not save it.',
    ],
  },
  {
    id: 'fingerspelling',
    title: 'Fingerspelling and signs',
    body: [
      'You can sign a word or fingerspell it, one letter at a time. Both count.',
      'Use a sign when the word has a common one. Fingerspell names, brands and words with no common sign.',
    ],
    tips: [
      'Fingerspell at a steady pace and hold each letter for a moment.',
      'For a double letter, make the letter twice.',
      'Some signs match more than one English word. If the wrong word comes back, fingerspell it.',
    ],
  },
];

/** The practice round: no timer, three easy categories, an easy letter. */
export const PRACTICE_LETTER = 'B';
export const PRACTICE_CATEGORIES: readonly Category[] = [
  { id: 'learn-animal', text: 'An animal' },
  { id: 'learn-food', text: 'Something you eat' },
  { id: 'learn-home', text: 'Something in a home' },
];

/** Pages, then the practice round, then the closing page. */
export const LEARN_STEP_COUNT = LEARN_PAGES.length + 2;
