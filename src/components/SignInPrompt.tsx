import { useRouter } from 'expo-router';

import { EmptyState } from './EmptyState';

/**
 * Shown in place of a feature that belongs to a player (leaderboard, hints,
 * saved progress) when nobody is signed in. Playing never shows this.
 */
export function SignInPrompt({ feature }: { feature: string }) {
  const router = useRouter();
  return (
    <EmptyState
      title="Sign in to use this"
      message={`${feature} needs an account. You can keep playing without one.`}
      actionLabel="Sign in"
      onAction={() => router.push('/account')}
    />
  );
}
