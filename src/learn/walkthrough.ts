/**
 * The steps of Learn to play and the rules for its one signed attempt.
 *
 *   coach 0..n-1   spotlight each part of the play screen in turn
 *   sign           the player signs one word for the first category
 *   result         the answer lands in the category, accepted or rejected
 *   explain        "repeat, then Finish round"; the timer runs to 0:00
 *   done
 *
 * The signed attempt uses the real recognition path and the real rules
 * (judgeSignedAnswer). An accepted answer ends the signing part. A rejected one
 * may be retried, up to MAX_SIGN_ATTEMPTS attempts in all.
 *
 * Pure state: no timers, no camera. See the tests.
 */
import { rejectedReadDetail, type SignedAnswerVerdict } from '@/game';

import { COACH_MARKS } from './content';

export const MAX_SIGN_ATTEMPTS = 3;

export type WalkStep =
  | { kind: 'coach'; index: number }
  | { kind: 'sign' }
  | { kind: 'result' }
  | { kind: 'explain' }
  | { kind: 'done' };

export type SignResult =
  /** `heard` is the text exactly as recognized: the translation shown to the player. */
  | { accepted: true; answer: string; heard: string }
  | { accepted: false; detail: string; heard: string };

export interface WalkState {
  step: WalkStep;
  /** Signed attempts that came back with a verdict. Cancelling the camera is not an attempt. */
  attempts: number;
  /** The latest attempt. Null before the first one, and when the player went on without signing. */
  result: SignResult | null;
}

export type WalkAction =
  | { type: 'next' }
  | { type: 'back' }
  /** Recognition finished. `heard` is the recognized text. */
  | { type: 'signed'; verdict: SignedAnswerVerdict; heard: string; letter: string }
  /** From the result step after a rejection: sign again. */
  | { type: 'retry' };

export const INITIAL_WALK: WalkState = { step: { kind: 'coach', index: 0 }, attempts: 0, result: null };

/** Coach marks, then sign, result, explain and done. */
export const WALK_STEP_COUNT = COACH_MARKS.length + 4;

/** 1-based position, for "Step 3 of 10". */
export function stepNumber(step: WalkStep): number {
  if (step.kind === 'coach') return step.index + 1;
  const after = { sign: 1, result: 2, explain: 3, done: 4 }[step.kind];
  return COACH_MARKS.length + after;
}

/** The player may open the camera: no accepted answer yet, and attempts left. */
export function canSign(state: WalkState): boolean {
  return state.result?.accepted !== true && state.attempts < MAX_SIGN_ATTEMPTS;
}

/** On the result step: offer "Try again". */
export function canRetry(state: WalkState): boolean {
  return state.step.kind === 'result' && state.result?.accepted === false && canSign(state);
}

export function walkReducer(state: WalkState, action: WalkAction): WalkState {
  const { step } = state;
  switch (action.type) {
    case 'next':
      if (step.kind === 'coach') {
        return step.index + 1 < COACH_MARKS.length
          ? { ...state, step: { kind: 'coach', index: step.index + 1 } }
          : { ...state, step: { kind: 'sign' } };
      }
      // Going on from the sign step without an answer: the result step explains what would have happened.
      if (step.kind === 'sign') return { ...state, step: { kind: 'result' } };
      if (step.kind === 'result') return { ...state, step: { kind: 'explain' } };
      if (step.kind === 'explain') return { ...state, step: { kind: 'done' } };
      return state;

    case 'back':
      if (step.kind === 'coach') return step.index > 0 ? { ...state, step: { kind: 'coach', index: step.index - 1 } } : state;
      if (step.kind === 'sign') return { ...state, step: { kind: 'coach', index: COACH_MARKS.length - 1 } };
      if (step.kind === 'result') return { ...state, step: { kind: 'sign' } };
      if (step.kind === 'explain') return { ...state, step: { kind: 'result' } };
      return { ...state, step: { kind: 'explain' } };

    case 'signed': {
      if (step.kind !== 'sign' || !canSign(state)) return state;
      const { verdict, heard, letter } = action;
      const result: SignResult =
        verdict.kind === 'accepted'
          ? { accepted: true, answer: verdict.answer, heard }
          : { accepted: false, detail: rejectedReadDetail(verdict, letter), heard };
      return { step: { kind: 'result' }, attempts: state.attempts + 1, result };
    }

    case 'retry':
      return canRetry(state) ? { ...state, step: { kind: 'sign' } } : state;
  }
}
