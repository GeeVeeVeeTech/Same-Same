/**
 * When to show Learn mode (first-run onboarding), and how its "done" mark
 * moves between this device and the player's profile.
 *
 * Two marks:
 *   profile  profiles.onboarding_completed_at, for a signed-in player. It
 *            follows the account, so a returning player on a new install is
 *            not shown Learn mode again.
 *   local    saved on this device. It covers playing signed out: Learn mode is
 *            offered once, and that is remembered here.
 *
 * Finishing or skipping sets both where possible. On sign-in they are
 * reconciled (learnSync): whichever is set is copied to the other.
 *
 * Pure functions, no storage and no network: see the tests.
 */

export interface LearnInputs {
  /** The saved settings have been read from the device. */
  localReady: boolean;
  /** When Learn mode was finished or skipped on this device. */
  localCompletedAt: string | null;
  auth: 'unconfigured' | 'loading' | 'signed-out' | 'signed-in';
  /**
   * The signed-in player's profile:
   *   undefined  not loaded yet
   *   null       could not be loaded (no row, or an error)
   *   otherwise  its onboarding_completed_at
   */
  profile?: { onboardingCompletedAt: string | null } | null;
}

export type LearnDecision =
  /** Not enough is known yet. Decide nothing, show nothing. */
  | 'wait'
  /** Show Learn mode. */
  | 'offer'
  | 'skip';

export function decideLearn(input: LearnInputs): LearnDecision {
  if (!input.localReady || input.auth === 'loading') return 'wait';
  if (input.auth === 'signed-in') {
    if (input.profile === undefined) return 'wait';
    if (input.profile !== null) {
      // The account decides. A mark made on this device while signed out counts too:
      // it is about to be copied to the profile (learnSync).
      return input.profile.onboardingCompletedAt !== null || input.localCompletedAt !== null ? 'skip' : 'offer';
    }
    // No usable profile: fall through to this device's mark.
  }
  return input.localCompletedAt === null ? 'offer' : 'skip';
}

export interface LearnSync {
  /** Write the device's mark to the profile (done signed out, then signed in). */
  profileCompletedAt: string | null;
  /** Write the profile's mark to the device (returning player, new install). */
  localCompletedAt: string | null;
}

/** What to copy where once a signed-in player's profile is known. Nothing in every other case. */
export function learnSync(input: LearnInputs): LearnSync {
  const none: LearnSync = { profileCompletedAt: null, localCompletedAt: null };
  if (!input.localReady || input.auth !== 'signed-in' || !input.profile) return none;
  const onProfile = input.profile.onboardingCompletedAt;
  const onDevice = input.localCompletedAt;
  if (onProfile === null && onDevice !== null) return { ...none, profileCompletedAt: onDevice };
  if (onProfile !== null && onDevice === null) return { ...none, localCompletedAt: onProfile };
  return none;
}
