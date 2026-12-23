import { useEffect, useState } from 'react';

import { useAuth } from '@/auth';
import { useGameStore } from '@/store/gameStore';

import { decideLearn, learnSync, type LearnDecision, type LearnInputs } from './gating';

/** True once the saved settings (and the local Learn mode mark) have been read from the device. */
function useStoreHydrated(): boolean {
  const [hydrated, setHydrated] = useState(() => useGameStore.persist.hasHydrated());
  useEffect(() => {
    const done = useGameStore.persist.onFinishHydration(() => setHydrated(true));
    // It may have finished between the first render and this effect.
    const timer = setTimeout(() => useGameStore.persist.hasHydrated() && setHydrated(true), 0);
    return () => {
      done();
      clearTimeout(timer);
    };
  }, []);
  return hydrated;
}

function useLearnInputs(): LearnInputs {
  const auth = useAuth();
  const localReady = useStoreHydrated();
  const localCompletedAt = useGameStore((s) => s.learnCompletedAt);
  const profile =
    auth.status !== 'signed-in'
      ? undefined
      : auth.profile
        ? { onboardingCompletedAt: auth.profile.onboardingCompletedAt }
        : auth.profileError
          ? null
          : undefined;
  return { localReady, localCompletedAt, auth: auth.status, profile };
}

/**
 * Whether to show Learn mode now. Also keeps the device's mark and the
 * profile's mark in step after sign-in (see gating.ts).
 */
export function useLearnGate(): LearnDecision {
  const auth = useAuth();
  const setLearnCompleted = useGameStore((s) => s.setLearnCompleted);
  const input = useLearnInputs();
  const sync = learnSync(input);
  const { completeOnboarding } = auth;

  useEffect(() => {
    if (sync.localCompletedAt) setLearnCompleted(sync.localCompletedAt);
  }, [sync.localCompletedAt, setLearnCompleted]);
  useEffect(() => {
    if (sync.profileCompletedAt) void completeOnboarding(sync.profileCompletedAt);
  }, [sync.profileCompletedAt, completeOnboarding]);

  return decideLearn(input);
}

/** Marks Learn mode finished or skipped: on this device, and on the profile when signed in. */
export function useCompleteLearn(): () => void {
  const auth = useAuth();
  const setLearnCompleted = useGameStore((s) => s.setLearnCompleted);
  return () => {
    const now = new Date().toISOString();
    setLearnCompleted(now);
    if (auth.status === 'signed-in') void auth.completeOnboarding(now);
  };
}
