import { createFileClipStore, withClipCache } from './signClipCache';
import { createProxySignSpeakClient, createSignSpeakClient, type SignSpeakService } from './signSpeak';
import {
  SIGN_SPEAK_DEFAULT_AVATAR,
  SIGN_SPEAK_DEFAULT_AVATAR_MODEL,
  createMockSignAvatar,
  createSignSpeakAvatarClient,
  type SignAvatarService,
} from './signSpeakAvatar';
import { createMockSignSpeak, mockWordFor } from './signSpeakMock';

export * from './signSpeak';
export * from './signSpeakAvatar';
export { createMockSignSpeak } from './signSpeakMock';

// Expo inlines EXPO_PUBLIC_ variables at build time; they must be read with dot notation.
const API_KEY = process.env.EXPO_PUBLIC_SIGN_SPEAK_API_KEY?.trim() || undefined;
const PROXY_URL = process.env.EXPO_PUBLIC_SIGN_SPEAK_PROXY_URL?.trim() || undefined;
const MODEL = process.env.EXPO_PUBLIC_SIGN_SPEAK_MODEL?.trim() || undefined;
const AVATAR = process.env.EXPO_PUBLIC_SIGN_SPEAK_AVATAR?.trim() || SIGN_SPEAK_DEFAULT_AVATAR;
const AVATAR_MODEL = process.env.EXPO_PUBLIC_SIGN_SPEAK_AVATAR_MODEL?.trim() || SIGN_SPEAK_DEFAULT_AVATAR_MODEL;

/** True when a key or proxy is configured, so the real services can be used. */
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

/** Recognition: proxy if configured, else the direct client if a key is set, else the mock. */
export function getSignSpeakService({ useMock, letter }: ServiceChoice): SignSpeakService {
  if (useMock || !isSignSpeakConfigured) {
    return createMockSignSpeak({ nextText: () => mockWordFor(letter?.() ?? 'B') });
  }
  if (PROXY_URL) return createProxySignSpeakClient(PROXY_URL, { model: MODEL });
  return createSignSpeakClient({ apiKey: API_KEY, model: MODEL });
}

// One cached instance per mode, so clips are shared by every screen.
let liveAvatar: SignAvatarService | undefined;
let mockAvatar: SignAvatarService | undefined;

/** Avatar generation for Marley, with clips cached by text. Same selection rule as recognition. */
export function getSignAvatarService({ useMock }: { useMock: boolean }): SignAvatarService {
  if (useMock || !isSignSpeakConfigured) {
    return (mockAvatar ??= withClipCache(createMockSignAvatar()));
  }
  return (liveAvatar ??= withClipCache(
    createSignSpeakAvatarClient({
      apiKey: PROXY_URL ? undefined : API_KEY,
      baseUrl: PROXY_URL,
      kind: PROXY_URL ? 'proxy' : 'live',
      model: AVATAR_MODEL,
      avatar: AVATAR,
    }),
    createFileClipStore(`${AVATAR_MODEL}|${AVATAR}`),
  ));
}
