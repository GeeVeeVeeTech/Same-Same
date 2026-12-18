import { createProxySignSpeakClient, createSignSpeakClient, type SignSpeakService } from './signSpeak';
import { createMockSignSpeak, mockWordFor } from './signSpeakMock';

export * from './signSpeak';
export { createMockSignSpeak } from './signSpeakMock';

// Expo inlines EXPO_PUBLIC_ variables at build time; they must be read with dot notation.
const API_KEY = process.env.EXPO_PUBLIC_SIGN_SPEAK_API_KEY?.trim() || undefined;
const PROXY_URL = process.env.EXPO_PUBLIC_SIGN_SPEAK_PROXY_URL?.trim() || undefined;
const MODEL = process.env.EXPO_PUBLIC_SIGN_SPEAK_MODEL?.trim() || undefined;

/** True when a key or proxy is configured, so the real service can be used. */
export const isSignSpeakConfigured = Boolean(API_KEY || PROXY_URL);

if (__DEV__ && API_KEY?.startsWith('s8k_sk_')) {
  console.warn(
    'EXPO_PUBLIC_SIGN_SPEAK_API_KEY is a secret key. It is bundled into the app. ' +
      'Use a publishable key (s8k_pk_) or EXPO_PUBLIC_SIGN_SPEAK_PROXY_URL instead.',
  );
}

export interface ServiceChoice {
  /** Force the mock even when a key is configured. */
  useMock: boolean;
  /** Current round letter, so the mock returns a fitting word. */
  letter?: () => string | undefined;
}

/** Proxy if configured, else the direct client if a key is set, else the mock. */
export function getSignSpeakService({ useMock, letter }: ServiceChoice): SignSpeakService {
  if (useMock || !isSignSpeakConfigured) {
    return createMockSignSpeak({ nextText: () => mockWordFor(letter?.() ?? 'B') });
  }
  if (PROXY_URL) return createProxySignSpeakClient(PROXY_URL, { model: MODEL });
  return createSignSpeakClient({ apiKey: API_KEY, model: MODEL });
}
