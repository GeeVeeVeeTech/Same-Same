/**
 * Which Marley to show, as pure functions of game state.
 * No React or React Native imports, so the mapping is unit-tested directly.
 */

export type MascotState = 'idle' | 'thinking' | 'success' | 'retry' | 'alert' | 'sleepy';

export const MASCOT_STATES: readonly MascotState[] = ['idle', 'thinking', 'success', 'retry', 'alert', 'sleepy'];

export const MASCOT_LABELS: Record<MascotState, string> = {
  idle: 'Marley is watching',
  thinking: 'Marley is thinking',
  success: 'Marley is celebrating',
  retry: 'Marley says try again',
  alert: 'Marley is alert',
  sleepy: 'Marley is sleepy',
};

/** Marley goes on alert from this many seconds left until the round ends. */
export const ALERT_AT_SECONDS = 30;
/** How long a success or retry reaction shows before returning to idle. */
export const REACTION_MS = 1200;

export type MascotReaction = 'success' | 'retry';

export interface PlayMascotInput {
  /** ASL recognition is in flight. */
  recognizing: boolean;
  /** A recent answer outcome that has not timed out yet. */
  reaction: MascotReaction | null;
  remainingSeconds: number;
}

/** The docked mascot during play. Order: thinking, then a reaction, then the timer alert. */
export function mascotForPlay({ recognizing, reaction, remainingSeconds }: PlayMascotInput): MascotState {
  if (recognizing) return 'thinking';
  if (reaction) return reaction;
  if (remainingSeconds > 0 && remainingSeconds <= ALERT_AT_SECONDS) return 'alert';
  return 'idle';
}

/** After the player commits an answer. An empty answer gets no reaction. */
export function reactionForAnswer(status: 'empty' | 'valid' | 'wrong-letter' | 'not-a-word' | 'repeated'): MascotReaction | null {
  if (status === 'valid') return 'success';
  if (status === 'wrong-letter' || status === 'not-a-word' || status === 'repeated') return 'retry';
  return null;
}

export type RecognitionOutcome = { kind: 'recognized'; lowConfidence: boolean } | { kind: 'failed' };

/** After ASL recognition: retry on low confidence or failure, otherwise success. */
export function mascotForRecognition(outcome: RecognitionOutcome): MascotReaction {
  return outcome.kind === 'recognized' && !outcome.lowConfidence ? 'success' : 'retry';
}

/** A good score is at least this share of the points: 8 of 12. Below it, Marley signs "Nice try". */
export const GOOD_SCORE = 2 / 3;

/** Results screen, and which line Marley signs before it. */
export function mascotForScore(total: number, max: number): MascotReaction {
  return max > 0 && total / max >= GOOD_SCORE ? 'success' : 'retry';
}
