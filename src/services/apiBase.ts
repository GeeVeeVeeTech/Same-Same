/**
 * Where the app's own API routes (app/api) live.
 *
 *   EXPO_PUBLIC_API_BASE_URL   set it to name the server outright, e.g. https://same-same.expo.app
 *   otherwise                  the Sign-Speak proxy address with /api/signspeak taken off,
 *                              since both are served by the same deployment
 *   otherwise, on web          the page's own origin ('')
 *
 * Returns null on a phone with neither variable: there is no server to call.
 */
export function apiBaseFrom(explicit: string | undefined, proxyUrl: string | undefined, isWeb: boolean): string | null {
  const strip = (url: string) => url.trim().replace(/\/+$/, '');
  if (explicit?.trim()) return strip(explicit);
  if (proxyUrl?.trim()) {
    const proxy = strip(proxyUrl);
    if (/\/api\/signspeak$/.test(proxy)) return proxy.replace(/\/api\/signspeak$/, '');
  }
  return isWeb ? '' : null;
}
