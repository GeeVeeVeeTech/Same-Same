/**
 * Who is signed in, and their profile.
 *
 * The game never needs this to play. It is for the features that belong to a
 * player: the leaderboard, hints and saved progress. Screens for those use
 * `status` to decide between their content and a prompt to sign in.
 */
import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';

import { API_BASE } from '@/services/api';
import { disableMatchNotifications, enableMatchNotifications } from '@/services/push';
import { syncPurchasesUser } from '@/services/purchases';
import { supabase } from '@/services/supabase';

import { PROFILE_COLUMNS, cleanDisplayName, toProfile, type Profile, type ProfileRow } from './profile';
import { signInWithAppleNative, signInWithOAuth, type OAuthProvider, type SignInResult } from './signIn';

export type AuthStatus =
  /** This build has no Supabase address or key. Everything else still works. */
  | 'unconfigured'
  /** Reading the saved session. */
  | 'loading'
  | 'signed-out'
  | 'signed-in';

export interface AuthValue {
  status: AuthStatus;
  userId: string | null;
  email: string | null;
  /** Null while it loads, and when the row is missing (migration not applied). */
  profile: Profile | null;
  profileError: string | null;
  signInWithApple: (native: boolean) => Promise<SignInResult>;
  signInWithGoogle: () => Promise<SignInResult>;
  signOut: () => Promise<void>;
  /** Returns an error message, or null when saved. */
  updateDisplayName: (name: string) => Promise<string | null>;
  /** Marks Learn mode finished or skipped, now or at the given time. Returns an error message, or null. */
  completeOnboarding: (at?: string) => Promise<string | null>;
  /** Deletes the account on the server, then signs out. Returns an error message, or null. */
  deleteAccount: () => Promise<string | null>;
  refreshProfile: () => Promise<void>;
}

const NOT_CONFIGURED = 'Sign-in is not set up in this build.';

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(supabase === null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  const userId = session?.user.id ?? null;

  // The store customer follows the account: set at app start, on sign-in and on sign-out.
  useEffect(() => {
    if (ready) void syncPurchasesUser(userId);
  }, [ready, userId]);

  // Match notifications follow the account too. This never asks for permission: that is done when
  // the player first looks for a match. It keeps the phone's token current where they said yes.
  useEffect(() => {
    if (ready && userId) void enableMatchNotifications({ ask: false });
  }, [ready, userId]);

  // The saved session, then every change to it (sign-in, refresh, sign-out).
  useEffect(() => {
    if (!supabase) return;
    let alive = true;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!alive) return;
        setSession(data.session);
        setReady(true);
      })
      .catch(() => alive && setReady(true));
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      if (!alive) return;
      setSession(next);
      setReady(true);
    });
    return () => {
      alive = false;
      data.subscription.unsubscribe();
    };
  }, []);

  // On phones the token is refreshed only while the app is in front.
  useEffect(() => {
    if (!supabase || Platform.OS === 'web') return;
    const client = supabase;
    const sync = (state: string | null | undefined) => {
      if (state === 'active') void client.auth.startAutoRefresh();
      else void client.auth.stopAutoRefresh();
    };
    sync(AppState.currentState);
    const subscription = AppState.addEventListener('change', sync);
    return () => subscription.remove();
  }, []);

  const loadProfile = useCallback(async (id: string | null) => {
    if (!supabase || !id) {
      setProfile(null);
      setProfileError(null);
      return;
    }
    const { data, error } = await supabase.from('profiles').select(PROFILE_COLUMNS).eq('id', id).maybeSingle();
    if (error) {
      setProfile(null);
      setProfileError(error.message);
    } else if (!data) {
      setProfile(null);
      setProfileError('Your profile was not found. The database migration may not have been applied.');
    } else {
      setProfile(toProfile(data as ProfileRow));
      setProfileError(null);
    }
  }, []);

  useEffect(() => {
    // On the next tick: loadProfile ends in state updates, which do not belong in the effect body.
    const timer = setTimeout(() => void loadProfile(userId), 0);
    return () => clearTimeout(timer);
  }, [userId, loadProfile]);

  const value = useMemo<AuthValue>(() => {
    const status: AuthStatus = !supabase ? 'unconfigured' : !ready ? 'loading' : session ? 'signed-in' : 'signed-out';
    const notConfigured: SignInResult = { ok: false, cancelled: false, message: NOT_CONFIGURED };

    const updateOwnRow = async (patch: Record<string, unknown>): Promise<string | null> => {
      if (!supabase || !userId) return 'Sign in first.';
      const { data, error } = await supabase.from('profiles').update(patch).eq('id', userId).select(PROFILE_COLUMNS).maybeSingle();
      if (error) return error.message;
      if (data) setProfile(toProfile(data as ProfileRow));
      return null;
    };

    return {
      status,
      userId,
      email: session?.user.email ?? null,
      profile,
      profileError,
      signInWithApple: (native) =>
        !supabase ? Promise.resolve(notConfigured) : native ? signInWithAppleNative(supabase) : signInWithOAuth(supabase, 'apple'),
      signInWithGoogle: () => (!supabase ? Promise.resolve(notConfigured) : signInWithOAuth(supabase, 'google' satisfies OAuthProvider)),
      signOut: async () => {
        // While the session still works: this phone stops getting the player's notifications.
        await disableMatchNotifications().catch(() => undefined);
        await supabase?.auth.signOut();
      },
      updateDisplayName: async (name) => {
        const clean = cleanDisplayName(name);
        if (!clean) return 'Enter a name.';
        return updateOwnRow({ display_name: clean });
      },
      completeOnboarding: (at) => updateOwnRow({ onboarding_completed_at: at ?? new Date().toISOString() }),
      deleteAccount: async () => {
        if (!supabase || !session) return 'Sign in first.';
        if (API_BASE === null) return 'This build has no server address, so the account cannot be deleted from here.';
        try {
          const response = await fetch(`${API_BASE}/api/account/delete`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${session.access_token}` },
          });
          if (!response.ok) {
            const body = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
            return body?.error?.message ?? 'The account could not be deleted. Try again.';
          }
        } catch {
          return 'Could not reach the server. Check your connection and try again.';
        }
        // The account is gone, so the server sign-out would fail: clear this device only.
        await supabase.auth.signOut({ scope: 'local' });
        return null;
      },
      refreshProfile: () => loadProfile(userId),
    };
  }, [ready, session, userId, profile, profileError, loadProfile]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>.');
  return value;
}
