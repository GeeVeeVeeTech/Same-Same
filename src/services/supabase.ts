/**
 * The Supabase client: sign-in, the player's profile and, later, the
 * leaderboard and hints.
 *
 * Both values are public (they ship in the app). Row level security in the
 * database is what protects the data, never these.
 *   EXPO_PUBLIC_SUPABASE_URL              https://<project-ref>.supabase.co
 *   EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY  sb_publishable_... (the older "anon" key also works,
 *                                         here or as EXPO_PUBLIC_SUPABASE_ANON_KEY)
 *
 * With either one missing, `supabase` is null and the game runs signed out.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';

import { sessionStorage } from '@/auth/sessionStorage';

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() || undefined;
const SUPABASE_KEY =
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() || process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim() || undefined;

/** True while a web page is being rendered on the server: no storage, no timers, no user. */
const onServer = Platform.OS === 'web' && typeof window === 'undefined';

export const supabase: SupabaseClient | null =
  SUPABASE_URL && SUPABASE_KEY
    ? createClient(SUPABASE_URL, SUPABASE_KEY, {
        auth: {
          // Keychain / keystore on phones, localStorage on web (src/auth/sessionStorage*).
          storage: sessionStorage,
          persistSession: !onServer,
          autoRefreshToken: !onServer,
          // On web an OAuth sign-in returns to the page with the session in the address.
          detectSessionInUrl: Platform.OS === 'web' && !onServer,
        },
      })
    : null;

export const supabaseConfigured = supabase !== null;
