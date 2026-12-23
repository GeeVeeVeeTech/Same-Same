/**
 * Sign-Speak sign language recognition (ASL video -> English text).
 *
 * Written against Sign-Speak's v1 REST docs (https://docs.sign-speak.com,
 * OpenAPI at https://docs.sign-speak.com/openapi.json), read 2026-12-17:
 *
 *   POST {base}/sign/translations         -> 202, job in status "queued"
 *     headers: Authorization: Bearer <key>, Content-Type: application/json
 *     body:    { model, input: { data: <base64>, mime_type }, hint? }
 *   GET  {base}/sign/translations/{id}    -> job; poll until status is
 *                                            completed | failed | canceled
 *   POST {base}/sign/translations/{id}/cancel
 *
 *   job:   { id, status, text: string|null, confidence: number|null (0..1), error, ... }
 *   error: { error: { type, code, message, param }, request_id }
 *
 * Not documented by Sign-Speak, so chosen here and easy to change:
 *   - the polling interval and overall timeout,
 *   - which video containers are accepted (iOS records .mov, Android .mp4;
 *     the server sniffs the bytes and answers `unsupported_media` if it can't read them),
 *   - a low-confidence threshold (confidence is "not a calibrated probability"),
 *   - fingerspelling support (the docs do not mention it).
 *
 * Everything the app uses goes through the SignSpeakService interface, so the
 * mock in ./signSpeakMock.ts can be swapped in for development and tests.
 */

export interface VideoClip {
  /** Local file URI of the recorded clip. */
  uri: string;
  mimeType?: string;
}

export interface RecognitionResult {
  text: string;
  /** 0..1 when the service reports one. A relative score, not a probability. */
  confidence?: number;
}

export interface RecognizeOptions {
  /** Context for the recognizer, e.g. the category and round letter. */
  hint?: string;
  /** Aborts the request (user cancelled, screen closed, round ended). */
  signal?: AbortSignal;
  /** Progress updates while the request runs, for showing a status to the player. */
  onStatus?: (status: RecognitionStatus) => void;
}

/**
 * Where a recognition request is:
 *   preparing   reading the recorded clip
 *   sending     uploading it
 *   queued      accepted by Sign-Speak, waiting to start
 *   recognizing Sign-Speak is working on it
 *   received    a result came back
 */
export type RecognitionStatus = 'preparing' | 'sending' | 'queued' | 'recognizing' | 'received';

export interface SignSpeakService {
  readonly kind: 'live' | 'proxy' | 'mock';
  recognize(video: VideoClip, options?: RecognizeOptions): Promise<RecognitionResult>;
}

export type SignSpeakErrorCode =
  | 'missing-key'
  | 'not-configured'
  | 'unauthorized'
  | 'quota'
  | 'rate-limited'
  | 'unsupported-media'
  | 'too-large'
  | 'network'
  | 'timeout'
  | 'aborted'
  | 'idle'
  | 'camera'
  | 'no-text'
  | 'failed'
  | 'server'
  | 'bad-response';

export class SignSpeakError extends Error {
  readonly code: SignSpeakErrorCode;
  readonly status?: number;
  readonly requestId?: string;
  cause?: unknown;

  constructor(code: SignSpeakErrorCode, message: string, extra: { status?: number; requestId?: string; cause?: unknown } = {}) {
    super(message);
    // The error this one was made from, kept for the development log.
    if (extra.cause !== undefined) this.cause = extra.cause;
    this.name = 'SignSpeakError';
    this.code = code;
    this.status = extra.status;
    this.requestId = extra.requestId;
  }
}

/** Plain-language message for the player. Never includes keys or raw server text. */
export function describeSignSpeakError(error: unknown): string {
  const code: SignSpeakErrorCode | 'unknown' = error instanceof SignSpeakError ? error.code : 'unknown';
  switch (code) {
    case 'missing-key':
      return 'Sign recognition is not set up on this device (no API key).';
    case 'not-configured':
      return 'Configuration error: sign recognition is not set up in this version of the app. You can type your answers.';
    case 'unauthorized':
      return 'Sign recognition rejected the API key.';
    case 'quota':
      return 'Sign recognition has run out of credit for now.';
    case 'rate-limited':
      return 'Sign recognition is busy. Wait a moment and try again.';
    case 'unsupported-media':
      return 'Sign recognition could not read that video.';
    case 'too-large':
      return 'That clip is too long. Try a shorter one.';
    case 'network':
      return 'No connection to sign recognition. Check your internet.';
    case 'timeout':
      return 'Sign recognition took too long.';
    case 'no-text':
      return 'No signs were recognized in that clip.';
    case 'aborted':
      return 'Recognition was cancelled.';
    case 'idle':
      return 'The connection was closed because nothing was signed.';
    case 'camera':
      return 'The camera could not start. Check that Same-Same is allowed to use it.';
    default:
      return 'Sign recognition had a problem.';
  }
}

/**
 * Development aid: prints an error the signing flow caught, with its name,
 * message and stack, and the same for the error it was made from. Returns a
 * one-line summary for showing on screen in a development build.
 */
export function logSignSpeakError(where: string, error: unknown, print: (...args: unknown[]) => void = console.warn): string {
  const describe = (e: unknown) => {
    const err = e as { name?: string; message?: string; stack?: string; code?: string } | null;
    return {
      line: `${err?.name ?? typeof e}${err?.code ? ` [${err.code}]` : ''}: ${err?.message ?? String(e)}`,
      stack: err?.stack,
    };
  };
  const top = describe(error);
  const cause = (error as { cause?: unknown } | null)?.cause;
  const inner = cause === undefined ? undefined : describe(cause);
  print(`[sign-speak] error in ${where}: ${top.line}`);
  if (top.stack) print(top.stack);
  if (inner) {
    print(`[sign-speak] caused by: ${inner.line}`);
    if (inner.stack) print(inner.stack);
  }
  return inner ? `${top.line} (caused by ${inner.line})` : top.line;
}

/**
 * Below this, the UI asks the player to double-check the text.
 * TODO: tune against real clips. Sign-Speak documents no recommended threshold.
 */
export const LOW_CONFIDENCE_THRESHOLD = 0.6;

export function isLowConfidence(result: RecognitionResult, threshold = LOW_CONFIDENCE_THRESHOLD): boolean {
  return typeof result.confidence === 'number' && result.confidence < threshold;
}

export const SIGN_SPEAK_BASE_URL = 'https://api.sign-speak.com/v1';
/** The model used in Sign-Speak's quickstart. Others are listed at GET /models. */
export const SIGN_SPEAK_DEFAULT_MODEL = 'iris.5.glance';

export interface SignSpeakClientConfig {
  /** Sent as `Authorization: Bearer`. Omit when `baseUrl` is a proxy that adds the key. */
  apiKey?: string;
  baseUrl?: string;
  /** Shared app token for our proxy, sent as X-App-Token. Not used for direct calls. */
  appToken?: string;
  model?: string;
  /** Budget for the whole create + poll loop. */
  timeoutMs?: number;
  pollIntervalMs?: number;
  kind?: 'live' | 'proxy';
  /** Injected for tests. */
  fetchImpl?: typeof fetch;
  /** Reads a local file as base64. Injected for tests. */
  readBase64?: (uri: string) => Promise<string>;
  sleep?: (ms: number) => Promise<void>;
}

/** Fields shared by every Sign-Speak background job. */
export interface SignSpeakJob {
  id: string;
  status: 'queued' | 'in_progress' | 'completed' | 'failed' | 'canceled';
  error?: { code?: string; message?: string } | null;
}

interface TranslationJob extends SignSpeakJob {
  text?: string | null;
  confidence?: number | null;
}

interface ApiErrorBody {
  error?: { type?: string; code?: string; message?: string };
  request_id?: string;
}

const TERMINAL = new Set(['completed', 'failed', 'canceled']);

async function defaultReadBase64(uri: string): Promise<string> {
  // Imported lazily so tests and the mock never load the native module.
  const { File } = await import('expo-file-system');
  return new File(uri).base64();
}

function mimeTypeFor(clip: VideoClip): string {
  if (clip.mimeType) return clip.mimeType;
  const ext = clip.uri.split('?')[0].split('.').pop()?.toLowerCase();
  if (ext === 'mov') return 'video/quicktime';
  if (ext === 'webm') return 'video/webm';
  return 'video/mp4';
}

export function errorFromResponse(status: number, body: ApiErrorBody | null): SignSpeakError {
  const apiCode = body?.error?.code ?? '';
  const extra = { status, requestId: body?.request_id };
  const message = `Sign-Speak ${status}${apiCode ? ` ${apiCode}` : ''}`;
  if (status === 401 || status === 403) return new SignSpeakError('unauthorized', message, extra);
  if (status === 402 || apiCode === 'quota_exceeded') return new SignSpeakError('quota', message, extra);
  if (status === 429) return new SignSpeakError('rate-limited', message, extra);
  if (status === 413) return new SignSpeakError('too-large', message, extra);
  if (apiCode === 'unsupported_media') return new SignSpeakError('unsupported-media', message, extra);
  return new SignSpeakError('server', message, extra);
}

function isJob(value: unknown): value is SignSpeakJob {
  const v = value as SignSpeakJob | null;
  return !!v && typeof v.id === 'string' && typeof v.status === 'string';
}

export interface RunJobParams {
  /** Collection path, e.g. "/sign/translations". */
  path: string;
  /** Builds the JSON body. Async so the caller can read a file first, inside the timeout. */
  body: () => Promise<Record<string, unknown>> | Record<string, unknown>;
  signal?: AbortSignal;
  onStatus?: (status: RecognitionStatus) => void;
}

/**
 * Creates a Sign-Speak background job and polls it until it completes.
 * Resolves with the completed job; rejects with SignSpeakError otherwise.
 */
export async function runSignSpeakJob<T extends SignSpeakJob>(
  config: SignSpeakClientConfig,
  { path, body, signal, onStatus }: RunJobParams,
): Promise<T> {
  const {
    apiKey,
    appToken,
    baseUrl = SIGN_SPEAK_BASE_URL,
    timeoutMs = 45_000,
    pollIntervalMs = 1_000,
    kind = 'live',
    sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
  } = config;
  if (kind === 'live' && !apiKey) {
    throw new SignSpeakError('missing-key', 'EXPO_PUBLIC_SIGN_SPEAK_API_KEY is not set.');
  }
  const base = baseUrl.replace(/\/+$/, '');
  const fetchImpl = config.fetchImpl ?? fetch;

  // One controller covers the caller's abort and our overall timeout.
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const onCallerAbort = () => controller.abort();
  if (signal?.aborted) controller.abort();
  signal?.addEventListener('abort', onCallerAbort);

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
  if (appToken && kind === 'proxy') headers['X-App-Token'] = appToken;

  const abortError = () =>
    timedOut
      ? new SignSpeakError('timeout', `No result within ${timeoutMs} ms.`)
      : new SignSpeakError('aborted', 'The request was cancelled.');

  const call = async (url: string, init: RequestInit): Promise<T> => {
    let response: Response;
    try {
      response = await fetchImpl(url, { ...init, headers, signal: controller.signal });
    } catch (cause) {
      if (controller.signal.aborted) throw abortError();
      throw new SignSpeakError('network', `Network request failed: ${String((cause as Error)?.message ?? cause)}`);
    }
    let parsed: unknown = null;
    try {
      parsed = await response.json();
    } catch {
      // Leave parsed null; handled below.
    }
    if (!response.ok) throw errorFromResponse(response.status, parsed as ApiErrorBody | null);
    if (!isJob(parsed)) throw new SignSpeakError('bad-response', 'Unexpected response shape.', { status: response.status });
    return parsed as T;
  };

  let jobId: string | undefined;
  try {
    const report = (status: SignSpeakJob['status']) =>
      onStatus?.(status === 'queued' ? 'queued' : status === 'in_progress' ? 'recognizing' : 'received');

    onStatus?.('preparing');
    const payload = await body();
    if (controller.signal.aborted) throw abortError();

    onStatus?.('sending');
    let job = await call(`${base}${path}`, { method: 'POST', body: JSON.stringify(payload) });
    jobId = job.id;
    report(job.status);

    let transientFailures = 0;
    while (!TERMINAL.has(job.status)) {
      await sleep(pollIntervalMs);
      if (controller.signal.aborted) throw abortError();
      try {
        job = await call(`${base}${path}/${encodeURIComponent(job.id)}`, { method: 'GET' });
        transientFailures = 0;
        report(job.status);
      } catch (error) {
        // Docs: retry 429 rate_limited, 500 and 503 with backoff. Also ride out a dropped poll.
        const retryable =
          error instanceof SignSpeakError &&
          (error.code === 'rate-limited' ||
            error.code === 'network' ||
            (error.code === 'server' && (error.status ?? 0) >= 500));
        if (!retryable || ++transientFailures > 3) throw error;
        await sleep(pollIntervalMs * 2 ** transientFailures);
      }
    }

    if (job.status !== 'completed') {
      throw new SignSpeakError(
        job.error?.code === 'unsupported_media' ? 'unsupported-media' : 'failed',
        `Sign-Speak job ${job.status}${job.error?.code ? `: ${job.error.code}` : ''}`,
      );
    }
    return job;
  } catch (error) {
    // Stop paying for a job nobody is waiting on. Best effort.
    if (jobId && error instanceof SignSpeakError && (error.code === 'timeout' || error.code === 'aborted')) {
      fetchImpl(`${base}${path}/${encodeURIComponent(jobId)}/cancel`, { method: 'POST', headers }).catch(() => {});
    }
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onCallerAbort);
  }
}

/**
 * The real recognition client. With `apiKey` it talks to Sign-Speak directly;
 * with a proxy `baseUrl` and no key it talks to our server, which exposes the
 * same /sign/translations paths and adds the Authorization header itself.
 */
export function createSignSpeakClient(config: SignSpeakClientConfig = {}): SignSpeakService {
  const { model = SIGN_SPEAK_DEFAULT_MODEL, kind = 'live', readBase64 = defaultReadBase64 } = config;

  return {
    kind,
    async recognize(video, options = {}) {
      const job = await runSignSpeakJob<TranslationJob>(config, {
        path: '/sign/translations',
        signal: options.signal,
        onStatus: options.onStatus,
        body: async () => {
          let data: string;
          try {
            data = await readBase64(video.uri);
          } catch (cause) {
            throw new SignSpeakError('failed', `Could not read the recorded clip: ${String((cause as Error)?.message ?? cause)}`);
          }
          return {
            model,
            input: { data, mime_type: mimeTypeFor(video) },
            ...(options.hint ? { hint: options.hint } : {}),
          };
        },
      });
      const text = (job.text ?? '').trim();
      if (!text) throw new SignSpeakError('no-text', 'The job completed with no text.');
      return { text, confidence: typeof job.confidence === 'number' ? job.confidence : undefined };
    },
  };
}

/**
 * Production path: requests go to our proxy (app/api/signspeak/[...path]+api.ts),
 * which adds the secret key on the server. `proxyUrl` ends in /api/signspeak.
 * No Sign-Speak key is sent from the app, only the shared app token.
 */
export function createProxySignSpeakClient(
  proxyUrl: string,
  config: Omit<SignSpeakClientConfig, 'apiKey' | 'baseUrl' | 'kind'> = {},
): SignSpeakService {
  return createSignSpeakClient({ ...config, baseUrl: proxyUrl, kind: 'proxy' });
}
