import type { Category } from '@/game';

/**
 * The words of How to play: a guided walkthrough over a demo of the real
 * play screen (app/learn.tsx). The order of steps and the rules for the one
 * signed attempt are in walkthrough.ts.
 */

/** The parts of the play screen the tour points at, in order. */
export type CoachTarget = 'letter' | 'categories' | 'timer' | 'sign' | 'type' | 'submit';

export interface CoachMark {
  target: CoachTarget;
  title: string;
  caption: string;
}

export const COACH_MARKS: readonly CoachMark[] = [
  {
    target: 'letter',
    title: 'The round letter',
    caption: "When you play, you'll see this letter. Every answer you give must start with it.",
  },
  {
    target: 'categories',
    title: 'The categories',
    caption: "When you play, you'll see a list like this. Give one answer for each category, one or two words.",
  },
  {
    target: 'timer',
    title: 'The timer',
    caption: "When you play, you'll see the time left here. It pauses while you sign. Marley warns you when time is short.",
  },
  {
    target: 'sign',
    title: 'Sign your answer',
    caption: 'Tap here to open the camera and sign your answer in ASL. You can sign the word or fingerspell it.',
  },
  {
    target: 'type',
    title: 'Type instead',
    caption: 'Tap here to type an answer instead of signing it. You can switch for each category, and the camera view has a Type instead button too.',
  },
  {
    target: 'submit',
    title: 'Submit the round',
    caption: 'Tap here when you are done to submit your answers and see your score.',
  },
];

export const SIGN_STEP = {
  title: 'Now get ready to sign your word',
  caption: (letter: string, category: string) =>
    `Tap Sign answer for "${category}" and sign one word that starts with ${letter}. Keep your hands and face in the picture.`,
  /** After the last allowed attempt. */
  outOfTries: 'That was the last try for this walkthrough. In a real round you can keep trying, or type the answer.',
};

export const RESULT_STEP = {
  title: 'Next, it auto-submits. Bam!',
  accepted: (answer: string, letter: string) =>
    `"${answer}" starts with ${letter}, so it went straight into the category. No button to press.`,
  rejected: 'This one was not used. A real round works the same way: an answer must be clear and start with the round letter.',
  /** The player went on without signing. */
  skipped: 'When you sign in a real round, the answer goes straight into the category as soon as it is read.',
};

export const EXPLAIN_STEP = {
  title: 'Then the rest',
  caption: 'Repeat for each category, then tap Finish round. If time runs out, the round ends and submits automatically.',
  timeUp: "Time's up: the round ended and your answers were submitted.",
};

export const DONE_STEP = {
  title: 'You are ready',
  caption: 'That is everything. You can open this again from the main menu, under How to play.',
};

/** The demo round: an easy letter, three easy categories, the clock stopped. */
export const DEMO_LETTER = 'B';
export const DEMO_TIMER_SECONDS = 180;
export const DEMO_CATEGORIES: readonly Category[] = [
  { id: 'learn-animal', text: 'An animal' },
  { id: 'learn-food', text: 'Something you eat' },
  { id: 'learn-home', text: 'Something in a home' },
];
