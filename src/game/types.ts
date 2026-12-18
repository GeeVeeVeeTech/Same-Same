/** Shared game types. Nothing in /src/game imports React or Expo. */

export type InputMode = 'keyboard' | 'asl';

export interface Category {
  id: string;
  text: string;
}

export interface RoundConfig {
  /** Round length in seconds. */
  timerSeconds: number;
  /** Number of categories dealt per round. */
  categoryCount: number;
  /** Uppercase letters that can never be the round letter. */
  excludedLetters: string[];
}

export interface Round {
  id: string;
  /** Uppercase A-Z. */
  letter: string;
  categories: Category[];
  timerSeconds: number;
}

/** categoryId -> raw answer text as the player entered it. */
export type AnswerSheet = Record<string, string>;

/** Returns a float in [0, 1), like Math.random. Injected so logic is testable. */
export type Rng = () => number;
