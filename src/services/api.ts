/**
 * Calls to the app's own API routes (app/api), as the signed-in player.
 * Where the server is: see apiBase.ts.
 */
import { Platform } from 'react-native';

import { apiBaseFrom } from './apiBase';
import { supabase } from './supabase';

export const API_BASE = apiBaseFrom(
  process.env.EXPO_PUBLIC_API_BASE_URL,
  process.env.EXPO_PUBLIC_SIGN_SPEAK_PROXY_URL,
  Platform.OS === 'web',
);

export type ApiResult<T> =
  | { ok: true; data: T }
  /** `code` is the server's error code, or 'network' / 'no-server' / 'signed-out' from this side. */
  | { ok: false; status: number; code: string; message: string };

/** GET or POST a JSON API route with the player's session token. */
export async function apiCall<T>(path: string, init: { method?: 'GET' | 'POST'; body?: unknown } = {}): Promise<ApiResult<T>> {
  if (API_BASE === null) return { ok: false, status: 0, code: 'no-server', message: 'This build has no server address.' };
  const token = (await supabase?.auth.getSession())?.data.session?.access_token;
  if (!token) return { ok: false, status: 401, code: 'signed-out', message: 'Sign in first.' };
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method: init.method ?? 'GET',
      headers: { Authorization: `Bearer ${token}`, ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
  } catch {
    return { ok: false, status: 0, code: 'network', message: 'Could not reach the server. Check your connection and try again.' };
  }
  const body = (await response.json().catch(() => null)) as { error?: { code?: string; message?: string } } | null;
  if (!response.ok) {
    return {
      ok: false,
      status: response.status,
      code: body?.error?.code ?? 'failed',
      message: body?.error?.message ?? 'Something went wrong. Try again.',
    };
  }
  return { ok: true, data: body as T };
}
