import { decideLearn, learnSync, type LearnInputs } from '../gating';

const T1 = '2026-12-01T10:00:00.000Z';
const T2 = '2026-12-20T10:00:00.000Z';

const input = (patch: Partial<LearnInputs>): LearnInputs => ({
  localReady: true,
  localCompletedAt: null,
  auth: 'signed-out',
  ...patch,
});

describe('Learn mode gating', () => {
  describe('signed out', () => {
    it('is offered on first launch', () => {
      expect(decideLearn(input({}))).toBe('offer');
    });

    it('is offered once: not again after it was finished or skipped on this device', () => {
      expect(decideLearn(input({ localCompletedAt: T1 }))).toBe('skip');
    });

    it('uses the same rule when sign-in is not set up in the build', () => {
      expect(decideLearn(input({ auth: 'unconfigured' }))).toBe('offer');
      expect(decideLearn(input({ auth: 'unconfigured', localCompletedAt: T1 }))).toBe('skip');
    });
  });

  describe('signed in', () => {
    it('is shown to a brand-new account', () => {
      expect(decideLearn(input({ auth: 'signed-in', profile: { onboardingCompletedAt: null } }))).toBe('offer');
    });

    it('is not shown to a returning player on a new install', () => {
      expect(decideLearn(input({ auth: 'signed-in', profile: { onboardingCompletedAt: T1 } }))).toBe('skip');
    });

    it('is not shown again to someone who did it signed out and then made an account', () => {
      expect(decideLearn(input({ auth: 'signed-in', localCompletedAt: T1, profile: { onboardingCompletedAt: null } }))).toBe('skip');
    });

    it('falls back to this device when the profile cannot be loaded', () => {
      expect(decideLearn(input({ auth: 'signed-in', profile: null }))).toBe('offer');
      expect(decideLearn(input({ auth: 'signed-in', profile: null, localCompletedAt: T1 }))).toBe('skip');
    });
  });

  describe('waiting', () => {
    it('decides nothing until the saved settings are read', () => {
      expect(decideLearn(input({ localReady: false }))).toBe('wait');
      expect(decideLearn(input({ localReady: false, localCompletedAt: T1 }))).toBe('wait');
    });

    it('decides nothing while the session or the profile is loading', () => {
      expect(decideLearn(input({ auth: 'loading' }))).toBe('wait');
      expect(decideLearn(input({ auth: 'signed-in', profile: undefined }))).toBe('wait');
      // Even with a local mark: the answer would be the same, but only the loaded profile settles it.
      expect(decideLearn(input({ auth: 'signed-in', profile: undefined, localCompletedAt: T1 }))).toBe('wait');
    });
  });
});

describe('Learn mode sync on sign-in', () => {
  const NONE = { profileCompletedAt: null, localCompletedAt: null };

  it('copies a mark made signed out to the new profile', () => {
    expect(learnSync(input({ auth: 'signed-in', localCompletedAt: T1, profile: { onboardingCompletedAt: null } }))).toEqual({
      profileCompletedAt: T1,
      localCompletedAt: null,
    });
  });

  it('copies the profile mark to a new install', () => {
    expect(learnSync(input({ auth: 'signed-in', profile: { onboardingCompletedAt: T2 } }))).toEqual({
      profileCompletedAt: null,
      localCompletedAt: T2,
    });
  });

  it('does nothing when both are set, or neither is', () => {
    expect(learnSync(input({ auth: 'signed-in', localCompletedAt: T1, profile: { onboardingCompletedAt: T2 } }))).toEqual(NONE);
    expect(learnSync(input({ auth: 'signed-in', profile: { onboardingCompletedAt: null } }))).toEqual(NONE);
  });

  it('does nothing signed out, while loading, or without a profile', () => {
    expect(learnSync(input({ localCompletedAt: T1 }))).toEqual(NONE);
    expect(learnSync(input({ auth: 'loading', localCompletedAt: T1 }))).toEqual(NONE);
    expect(learnSync(input({ auth: 'signed-in', localCompletedAt: T1, profile: undefined }))).toEqual(NONE);
    expect(learnSync(input({ auth: 'signed-in', localCompletedAt: T1, profile: null }))).toEqual(NONE);
    expect(learnSync(input({ auth: 'signed-in', localReady: false, profile: { onboardingCompletedAt: T2 } }))).toEqual(NONE);
  });
});
