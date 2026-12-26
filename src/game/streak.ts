/**
 * Sign streaks: consecutive answers accepted on the first sign attempt.
 *
 * An answer keeps the streak going only when it was signed, was accepted, and
 * took one attempt. Anything else (a retry, a typed answer, a hint, a rejected
 * answer) puts the streak back to zero. Answers count in the order they were
 * given (answerLog.ts); categories left blank come last and change nothing.
 *
 * Each answer is worth its points times the multiplier for the streak it
 * reached: 1x, then 1.5x from the 3rd in a row, then 2x from the 5th.
 *
 * Pure logic, shared by the app (the streak display) and the server (scoring).
 */

export interface StreakTier {
  /** Streak length at which this multiplier starts. */
  at: number;
  multiplier: number;
}

/** Highest first. */
export const STREAK_TIERS: readonly StreakTier[] = [
  { at: 5, multiplier: 2 },
  { at: 3, multiplier: 1.5 },
];

export function streakMultiplier(streak: number): number {
  for (const tier of STREAK_TIERS) if (streak >= tier.at) return tier.multiplier;
  return 1;
}

export interface StreakStep {
  /** The streak after this answer. */
  streak: number;
  multiplier: number;
}

/**
 * Walks the answers in the order they were given. `kept[i]` says whether answer
 * i keeps the streak going. Returns the streak and multiplier after each one.
 */
export function walkStreak(kept: readonly boolean[]): { steps: StreakStep[]; max: number } {
  let streak = 0;
  let max = 0;
  const steps = kept.map((keep) => {
    streak = keep ? streak + 1 : 0;
    max = Math.max(max, streak);
    return { streak, multiplier: streakMultiplier(streak) };
  });
  return { steps, max };
}
