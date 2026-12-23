/**
 * The sign-in flows. All of them end with a Supabase session, which
 * AuthProvider picks up from onAuthStateChange.
 *
 *   Apple on iOS     the system sheet (expo-apple-authentication), then
 *                    signInWithIdToken. No browser.
 *   Everything else  OAuth in a browser: Google everywhere, and Apple on
 *                    Android and web (the web fallback).
 *     - phones: an in-app browser session that returns to same-same://auth/callback
 *     - web:    a full-page redirect that returns to /account
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import * as AppleAuthentication from 'expo-apple-authentication';
import { makeRedirectUri } from 'expo-auth-session';
import * as Crypto from 'expo-crypto';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { parseAuthCallback } from './authUrl';
import { nameFromApple } from './profile';

export type OAuthProvider = 'google' | 'apple';

export type SignInResult =
  | { ok: true }
  /** The player closed the sheet or the browser. Not an error. */
  | { ok: false; cancelled: true }
  | { ok: false; cancelled: false; message: string };

const failed = (message: string): SignInResult => ({ ok: false, cancelled: false, message });

/** The app scheme is `same-same` (app.json). Add this address to Supabase's redirect URLs. */
export const NATIVE_REDIRECT_PATH = 'auth/callback';

/** Whether to show the system "Sign in with Apple" button (iOS 13+ only). */
export async function appleNativeAvailable(): Promise<boolean> {
  if (Platform.OS !== 'ios') return false;
  try {
    return await AppleAuthentication.isAvailableAsync();
  } catch {
    return false;
  }
}

export async function signInWithOAuth(client: SupabaseClient, provider: OAuthProvider): Promise<SignInResult> {
  if (Platform.OS === 'web') {
    // Leaves the page. The session is read from the address when it comes back (detectSessionInUrl).
    const { error } = await client.auth.signInWithOAuth({
      provider,
      options: { redirectTo: `${window.location.origin}/account` },
    });
    return error ? failed(error.message) : { ok: true };
  }

  const redirectTo = makeRedirectUri({ scheme: 'same-same', path: NATIVE_REDIRECT_PATH });
  const { data, error } = await client.auth.signInWithOAuth({
    provider,
    options: { redirectTo, skipBrowserRedirect: true },
  });
  if (error || !data?.url) return failed(error?.message ?? 'Could not start sign-in.');

  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== 'success') return { ok: false, cancelled: true };

  const callback = parseAuthCallback(result.url);
  if (callback.kind === 'error') return failed(callback.message);
  if (callback.kind === 'tokens') {
    const { error: sessionError } = await client.auth.setSession({
      access_token: callback.accessToken,
      refresh_token: callback.refreshToken,
    });
    return sessionError ? failed(sessionError.message) : { ok: true };
  }
  if (callback.kind === 'code') {
    const { error: codeError } = await client.auth.exchangeCodeForSession(callback.code);
    return codeError ? failed(codeError.message) : { ok: true };
  }
  return failed('Sign-in did not finish. Try again.');
}

/** iOS only. Call when appleNativeAvailable() is true. */
export async function signInWithAppleNative(client: SupabaseClient): Promise<SignInResult> {
  // Apple gets the SHA-256 of the nonce and puts it in the token; Supabase gets the
  // nonce itself and checks that the two match.
  const rawNonce = Crypto.randomUUID();
  const hashedNonce = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, rawNonce);

  let credential: AppleAuthentication.AppleAuthenticationCredential;
  try {
    credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
      nonce: hashedNonce,
    });
  } catch (error) {
    if ((error as { code?: string })?.code === 'ERR_REQUEST_CANCELED') return { ok: false, cancelled: true };
    return failed(String((error as Error)?.message ?? error));
  }
  if (!credential.identityToken) return failed('Apple did not return a sign-in token.');

  const { data, error } = await client.auth.signInWithIdToken({
    provider: 'apple',
    token: credential.identityToken,
    nonce: rawNonce,
  });
  if (error) return failed(error.message);

  // Apple gives the name once, on the very first sign-in, and only to the app.
  // Use it in place of the placeholder name the database gave the new profile.
  const name = nameFromApple(credential.fullName);
  if (name && data.user) {
    await client.from('profiles').update({ display_name: name }).eq('id', data.user.id).eq('display_name', 'Player');
  }
  return { ok: true };
}
