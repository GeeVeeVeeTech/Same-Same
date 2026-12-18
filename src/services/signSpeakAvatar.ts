/**
 * Sign-Speak sign language generation (English text -> video of a signing avatar).
 * Marley, the mascot, uses this to sign the round letter, categories and timer calls.
 *
 * Written against Sign-Speak's v1 REST docs (https://docs.sign-speak.com,
 * guides/inputs.md and openapi.json), read 2026-12-17:
 *
 *   POST {base}/sign/generations        -> 202, job in status "queued"
 *     body: { model, input: { text }, avatar?, size?, background?, background_color? }
 *   GET  {base}/sign/generations/{id}   -> job; when completed:
 *     output: { file_id, url (short-lived download URL), expires_at, mime_type, duration_sec }
 *   GET  {base}/avatars                 -> avatars this account can use
 *
 * Limitation: avatars are human signers picked by id. The only custom avatars are
 * "partner likeness" avatars arranged with Sign-Speak; the API has no parameter
 * for a character style, so it cannot render Marley (a fawn Akita). The app plays
 * the closest supported avatar and shows Marley art beside it.
 *
 * Not documented, so chosen here: polling interval, timeout, and how single
 * letters are produced (the docs do not mention fingerspelling).
 */
import { SignSpeakError, runSignSpeakJob, type SignSpeakClientConfig, type SignSpeakJob } from './signSpeak';

export interface VideoSource {
  /** Remote URL or local file URI of a silent video clip. */
  uri: string;
  mimeType?: string;
  /** True for the mock's stand-in clip, which does not show real signing. */
  placeholder?: boolean;
}

export interface SignTextOptions {
  signal?: AbortSignal;
}

export interface SignAvatarService {
  readonly kind: 'live' | 'proxy' | 'mock';
  signText(text: string, options?: SignTextOptions): Promise<VideoSource>;
}

/** The generation model in Sign-Speak's request example. Others: GET /models?modality=... */
export const SIGN_SPEAK_DEFAULT_AVATAR_MODEL = 'slg.3.md';
/** The avatar in Sign-Speak's request example. Marley is female, so this is the closest match. */
export const SIGN_SPEAK_DEFAULT_AVATAR = 'default-female';

export interface SignSpeakAvatarConfig extends SignSpeakClientConfig {
  /** Avatar id from GET /avatars. */
  avatar?: string;
}

interface GenerationJob extends SignSpeakJob {
  output?: { url?: string; mime_type?: string } | null;
}

export function createSignSpeakAvatarClient(config: SignSpeakAvatarConfig = {}): SignAvatarService {
  const { model = SIGN_SPEAK_DEFAULT_AVATAR_MODEL, avatar = SIGN_SPEAK_DEFAULT_AVATAR, kind = 'live' } = config;
  // Generation renders video, so it gets a longer budget than recognition.
  const jobConfig: SignSpeakClientConfig = { timeoutMs: 120_000, pollIntervalMs: 1_500, ...config };

  return {
    kind,
    async signText(text, options = {}) {
      const job = await runSignSpeakJob<GenerationJob>(jobConfig, {
        path: '/sign/generations',
        signal: options.signal,
        body: () => ({ model, input: { text }, avatar }),
      });
      const url = job.output?.url;
      if (!url) {
        throw new SignSpeakError('bad-response', 'The generation completed with no output video.');
      }
      return { uri: url, mimeType: job.output?.mime_type ?? 'video/mp4' };
    },
  };
}

export interface MockAvatarOptions {
  /** Resolves the placeholder clip's URI. Defaults to the bundled asset. */
  placeholderUri?: () => Promise<string>;
  delayMs?: number;
  /** When true, every call rejects (to exercise the static-art fallback). */
  fail?: boolean;
}

async function bundledPlaceholderUri(): Promise<string> {
  const { Asset } = await import('expo-asset');
  const asset = Asset.fromModule(require('../../assets/marley/placeholder-sign.mp4'));
  await asset.downloadAsync();
  return asset.localUri ?? asset.uri;
}

/** Stand-in for the avatar API. Returns the same short placeholder clip for any text. */
export function createMockSignAvatar(options: MockAvatarOptions = {}): SignAvatarService {
  const { placeholderUri = bundledPlaceholderUri, delayMs = 400, fail = false } = options;
  return {
    kind: 'mock',
    async signText() {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      if (fail) throw new Error('Mock avatar failure');
      return { uri: await placeholderUri(), mimeType: 'video/mp4', placeholder: true };
    },
  };
}
