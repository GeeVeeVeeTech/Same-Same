import {
  SignSpeakError,
  createProxySignSpeakClient,
  createSignSpeakClient,
  type SignSpeakService,
} from './signSpeak';
import { createMockSignSpeak, mockWordFor } from './signSpeakMock';

export * from './signSpeak';
export { createMockSignSpeak } from './signSpeakMock';

// Expo inlines EXPO_PUBLIC_ variables at build time; they must be read with dot notation.
const PROXY_URL = process.env.EXPO_PUBLIC_SIGN_SPEAK_PROXY_URL?.trim() || undefined;
const APP_TOKEN = process.env.EXPO_PUBLIC_SIGN_SPEAK_APP_TOKEN?.trim() || undefined;
const MODEL = process.env.EXPO_PUBLIC_SIGN_SPEAK_MODEL?.trim() || undefined;
// Sign-Speak keys are secret keys. The direct key is read in development only, so
// the bundler drops it from production builds, which must go through the proxy.
const DEV_API_KEY = __DEV__ ? process.env.EXPO_PUBLIC_SIGN_SPEAK_API_KEY?.trim() || undefined : undefined;

export type SignSpeakMode = 'mock' | 'proxy' | 'direct' | 'unconfigured';

export interface SignSpeakModeInput {
  proxyUrl?: string;
  /** Direct key. Only ever honoured when `isDev` is true. */
  apiKey?: string;
  isDev: boolean;
  /** The player's "Use mock service" setting. */
  useMock: boolean;
}

/**
 * How recognition is reached:
 *   proxy        EXPO_PUBLIC_SIGN_SPEAK_PROXY_URL is set (the production path)
 *   direct       development build with EXPO_PUBLIC_SIGN_SPEAK_API_KEY
 *   mock         chosen in Settings, or a development build with nothing configured
 *   unconfigured production build with no proxy: signing shows a configuration error
 */
export function chooseSignSpeakMode({ proxyUrl, apiKey, isDev, useMock }: SignSpeakModeInput): SignSpeakMode {
  if (useMock) return 'mock';
  if (proxyUrl) return 'proxy';
  if (isDev) return apiKey ? 'direct' : 'mock';
  return 'unconfigured';
}

/** The mode this build would use with the mock setting off. */
export const signSpeakMode: SignSpeakMode = chooseSignSpeakMode({
  proxyUrl: PROXY_URL,
  apiKey: DEV_API_KEY,
  isDev: __DEV__,
  useMock: false,
});

if (signSpeakMode === 'direct') {
  console.warn(
    'Sign-Speak: calling the API directly with EXPO_PUBLIC_SIGN_SPEAK_API_KEY. This is for development only. ' +
      'The key is a secret and EXPO_PUBLIC_ values are bundled into the app, so production builds refuse this path. ' +
      'Deploy the proxy and set EXPO_PUBLIC_SIGN_SPEAK_PROXY_URL (see README).',
  );
}

export interface ServiceChoice {
  /** Force the mock (the Settings toggle). */
  useMock: boolean;
  /** Current round letter, so the mock returns a fitting word. */
  letter?: () => string | undefined;
}

export function getSignSpeakService({ useMock, letter }: ServiceChoice): SignSpeakService {
  const mode = useMock ? 'mock' : signSpeakMode;
  switch (mode) {
    case 'proxy':
      return createProxySignSpeakClient(PROXY_URL as string, { model: MODEL, appToken: APP_TOKEN });
    case 'direct':
      return createSignSpeakClient({ apiKey: DEV_API_KEY, model: MODEL });
    case 'mock':
      return createMockSignSpeak({ nextText: () => mockWordFor(letter?.() ?? 'B') });
    case 'unconfigured':
      return {
        kind: 'proxy',
        recognize: () =>
          Promise.reject(
            new SignSpeakError('not-configured', 'EXPO_PUBLIC_SIGN_SPEAK_PROXY_URL is not set in this build.'),
          ),
      };
  }
}
