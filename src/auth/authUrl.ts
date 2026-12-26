/**
 * Reads the address an OAuth sign-in comes back on.
 *
 * Supabase returns either tokens in the fragment (implicit flow, the
 * supabase-js default):   same-same://auth/callback#access_token=...&refresh_token=...
 * or a code in the query (PKCE):  same-same://auth/callback?code=...
 * or an error in either place:    ...?error=access_denied&error_description=...
 */

export type AuthCallback =
  | { kind: 'tokens'; accessToken: string; refreshToken: string }
  | { kind: 'code'; code: string }
  | { kind: 'error'; message: string }
  | { kind: 'none' };

function params(part: string): URLSearchParams {
  return new URLSearchParams(part.replace(/^[?#]/, ''));
}

export function parseAuthCallback(url: string): AuthCallback {
  const hashAt = url.indexOf('#');
  const fragment = hashAt >= 0 ? url.slice(hashAt + 1) : '';
  const beforeHash = hashAt >= 0 ? url.slice(0, hashAt) : url;
  const queryAt = beforeHash.indexOf('?');
  const query = queryAt >= 0 ? beforeHash.slice(queryAt + 1) : '';

  // The fragment wins when both carry a value.
  const all = new Map<string, string>();
  for (const part of [query, fragment]) for (const [key, value] of params(part)) all.set(key, value);

  const error = all.get('error_description') ?? all.get('error');
  if (error) return { kind: 'error', message: error };
  const accessToken = all.get('access_token');
  const refreshToken = all.get('refresh_token');
  if (accessToken && refreshToken) return { kind: 'tokens', accessToken, refreshToken };
  const code = all.get('code');
  if (code) return { kind: 'code', code };
  return { kind: 'none' };
}
