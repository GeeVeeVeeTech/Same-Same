import {
  SignSpeakError,
  createProxySignSpeakClient,
  createSignSpeakClient,
  type SignSpeakService,
} from './signSpeak';
import { createMockSignSpeak, mockWordFor } from './signSpeakMock';
import { createDirectMinter, createProxyMinter, type MintClientSecret } from './signSpeakRealtime';
import { webrtcAvailable } from './webrtc';

export * from './signSpeak';
export * from './realtimeTranscript';
export * from './signSpeakRealtime';
export { createMockSignSpeak } from './signSpeakMock';

// Expo inlines EXPO_PUBLIC_ variables at build time; they must be read with dot notation.
const PROXY_URL = process.env.EXPO_PUBLIC_SIGN_SPEAK_PROXY_URL?.trim() || undefined;
const APP_TOKEN = process.env.EXPO_PUBLIC_SIGN_SPEAK_APP_TOKEN?.trim() || undefined;
const MODEL = process.env.EXPO_PUBLIC_SIGN_SPEAK_MODEL?.trim() || undefined;
// Sign-Speak keys are secret keys. The direct key is read in development only, so
// the bundler drops it from production builds, which must go through the proxy.
// Set to 1 to use the older record-a-clip-and-upload path instead of realtime sessions.
// A fallback until realtime has been tested on devices.
const FORCE_CLIP_UPLOAD = process.env.EXPO_PUBLIC_SIGN_SPEAK_CLIP_UPLOAD?.trim() === '1';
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
    'Sign-Speak: calling the API directly with EXPO_PUBLIC_SIGN_SPEAK_API_KEY (recognition and realtime client secrets). This is for development only. ' +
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

export type CaptureMode = 'realtime' | 'clip';

export interface CaptureModeInput {
  mode: SignSpeakMode;
  /** EXPO_PUBLIC_SIGN_SPEAK_CLIP_UPLOAD=1. */
  forceClipUpload: boolean;
  /** False in Expo Go and in old browsers. */
  webrtcAvailable: boolean;
}

/**
 * How the player's signing reaches Sign-Speak, and why:
 *   realtime  a live WebRTC session with interim text (the default)
 *   clip      record a clip, upload it, poll for the result. Used when the flag
 *             asks for it, when this build has no WebRTC, and for the mock.
 */
export function explainCaptureMode({ mode, forceClipUpload, webrtcAvailable: available }: CaptureModeInput): {
  capture: CaptureMode;
  reason: string;
} {
  if (mode === 'mock') return { capture: 'clip', reason: 'the mock service is in use (the Settings toggle, or a development build with no proxy URL and no direct key)' };
  if (mode === 'unconfigured') return { capture: 'clip', reason: 'EXPO_PUBLIC_SIGN_SPEAK_PROXY_URL is not set in this build' };
  if (forceClipUpload) return { capture: 'clip', reason: 'EXPO_PUBLIC_SIGN_SPEAK_CLIP_UPLOAD=1' };
  if (!available) return { capture: 'clip', reason: 'WebRTC is not available here (Expo Go, or a browser without camera access)' };
  return { capture: 'realtime', reason: mode === 'proxy' ? 'client secrets come from the proxy' : 'client secrets are minted with the development key' };
}

export function chooseCaptureMode(input: CaptureModeInput): CaptureMode {
  return explainCaptureMode(input).capture;
}

/**
 * Where realtime client secrets come from, or null when this answer should use
 * clip upload. Production always mints through the proxy: the direct key is
 * undefined outside __DEV__, so 'direct' cannot be chosen there.
 */
export function getRealtimeMinter({ useMock }: { useMock: boolean }): MintClientSecret | null {
  const mode = useMock ? 'mock' : signSpeakMode;
  const { capture, reason } = explainCaptureMode({ mode, forceClipUpload: FORCE_CLIP_UPLOAD, webrtcAvailable: webrtcAvailable() });
  // Not during server rendering, where there is never a camera and the answer means nothing.
  if (__DEV__ && typeof window !== 'undefined') {
    console.log(`[sign-speak] capture path: ${capture} (service mode: ${mode}). Reason: ${reason}.`);
  }
  if (capture !== 'realtime') return null;
  if (mode === 'proxy') return createProxyMinter(PROXY_URL as string, APP_TOKEN);
  return __DEV__ && DEV_API_KEY ? createDirectMinter(DEV_API_KEY) : null;
}
