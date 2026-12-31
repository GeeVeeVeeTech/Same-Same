import { COACH_MARKS } from '../content';
import {
  INITIAL_WALK,
  MAX_SIGN_ATTEMPTS,
  WALK_STEP_COUNT,
  canRetry,
  canSign,
  stepNumber,
  walkReducer,
  type WalkAction,
  type WalkState,
} from '../walkthrough';

const run = (state: WalkState, ...actions: WalkAction[]) => actions.reduce(walkReducer, state);
const next: WalkAction = { type: 'next' };
const back: WalkAction = { type: 'back' };
const accepted: WalkAction = { type: 'signed', verdict: { kind: 'accepted', answer: 'bear' }, heard: 'Bear.', letter: 'B' };
const wrongLetter: WalkAction = { type: 'signed', verdict: { kind: 'wrong-letter', answer: 'line' }, heard: 'Line', letter: 'B' };
const unsure: WalkAction = { type: 'signed', verdict: { kind: 'low-confidence' }, heard: 'Bear', letter: 'B' };

const atSign = () => run(INITIAL_WALK, ...COACH_MARKS.map(() => next));

describe('How to play walkthrough', () => {
  it('points at the play screen parts in order, then asks for a sign', () => {
    expect(COACH_MARKS.map((m) => m.target)).toEqual(['letter', 'categories', 'timer', 'marley', 'sign', 'connect', 'read', 'type', 'submit']);
    let state = INITIAL_WALK;
    COACH_MARKS.forEach((_, index) => {
      expect(state.step).toEqual({ kind: 'coach', index });
      expect(stepNumber(state.step)).toBe(index + 1);
      state = walkReducer(state, next);
    });
    expect(state.step).toEqual({ kind: 'sign' });
  });

  it('goes sign, result, explain, done, and numbers every step', () => {
    const kinds = ['sign', 'result', 'explain', 'done'] as const;
    let state = atSign();
    kinds.forEach((kind, i) => {
      expect(state.step.kind).toBe(kind);
      expect(stepNumber(state.step)).toBe(COACH_MARKS.length + i + 1);
      state = walkReducer(state, next);
    });
    expect(state.step.kind).toBe('done'); // Next does nothing on the last step.
    expect(stepNumber(state.step)).toBe(WALK_STEP_COUNT);
  });

  it('goes back one step at a time and stops at the first', () => {
    expect(run(INITIAL_WALK, back)).toEqual(INITIAL_WALK);
    expect(run(INITIAL_WALK, next, next, back).step).toEqual({ kind: 'coach', index: 1 });
    expect(run(atSign(), back).step).toEqual({ kind: 'coach', index: COACH_MARKS.length - 1 });
    expect(run(atSign(), next, next, next, back, back, back).step).toEqual({ kind: 'sign' });
  });

  describe('the one signed attempt', () => {
    it('lands an accepted answer and allows no second attempt', () => {
      const state = run(atSign(), accepted);
      expect(state).toEqual({ step: { kind: 'result' }, attempts: 1, result: { accepted: true, answer: 'bear', heard: 'Bear.' } });
      expect(canSign(state)).toBe(false);
      expect(canRetry(state)).toBe(false);
      // Back on the sign step, another read is ignored.
      expect(run(state, back, wrongLetter)).toEqual({ ...state, step: { kind: 'sign' } });
    });

    it('shows a rejection with the same detail as real play, and offers a retry', () => {
      const state = run(atSign(), wrongLetter);
      expect(state.step).toEqual({ kind: 'result' });
      expect(state.result).toEqual({
        accepted: false,
        heard: 'Line',
        detail: 'That looked like "line", which does not start with B. Try again, or type your answer.',
      });
      expect(canRetry(state)).toBe(true);
      expect(run(state, { type: 'retry' }).step).toEqual({ kind: 'sign' });
    });

    it(`allows ${MAX_SIGN_ATTEMPTS} attempts in all, then no more`, () => {
      const retry: WalkAction = { type: 'retry' };
      let state = run(atSign(), unsure, retry, wrongLetter, retry, unsure);
      expect(state.attempts).toBe(MAX_SIGN_ATTEMPTS);
      expect(state.step).toEqual({ kind: 'result' });
      expect(canRetry(state)).toBe(false);
      expect(canSign(state)).toBe(false);
      state = run(state, retry);
      expect(state.step).toEqual({ kind: 'result' }); // Retry is refused.
      expect(run(state, back, accepted).attempts).toBe(MAX_SIGN_ATTEMPTS); // And a late read is ignored.
    });

    it('accepts on a retry', () => {
      const state = run(atSign(), unsure, { type: 'retry' }, accepted);
      expect(state.attempts).toBe(2);
      expect(state.result).toMatchObject({ accepted: true, answer: 'bear' });
    });

    it('only counts reads that arrive on the sign step', () => {
      expect(run(INITIAL_WALK, accepted)).toEqual(INITIAL_WALK);
      expect(run(atSign(), next, accepted).attempts).toBe(0);
    });

    it('lets the player go on without signing', () => {
      const state = run(atSign(), next);
      expect(state).toEqual({ step: { kind: 'result' }, attempts: 0, result: null });
      expect(canRetry(state)).toBe(false);
      expect(run(state, next).step).toEqual({ kind: 'explain' });
    });
  });
});
