import { Redirect } from 'expo-router';

/**
 * Where a browser sign-in returns to on phones (same-same://auth/callback).
 * The in-app browser session hands the address straight to src/auth/signIn.ts,
 * so there is nothing to do here. This route exists so that, if the system
 * opens the link in the app instead, it lands on the account screen.
 */
export default function AuthCallback() {
  return <Redirect href="/account" />;
}
