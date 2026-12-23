/**
 * Mints a Sign-Speak realtime client secret, for
 * app/api/signspeak/realtime/client_secrets+api.ts.
 *
 * The app cannot hold the Sign-Speak secret key, so it asks this route for a
 * short-lived client secret and then connects to Sign-Speak directly with it
 * (WebRTC). The client secret can start one session with the config below and
 * nothing else.
 *
 * Rules:
 *   - The caller must send the shared app token (X-App-Token).
 *   - The session config is built here. The request body is never read, so a
 *     caller cannot pick a model, a modality or a longer-lived secret.
 *   - Only the client secret, its expiry and the ICE servers go back. The
 *     secret key is never in a response.
 *   - Minting is rate-limited per IP: each secret can start a billed session.
 */
import { realtimeClientSecretRequest, type RealtimeModels } from '@/services/realtimeSessionConfig';

import { APP_TOKEN_HEADER, clientIp, json, sameToken } from './signSpeakProxy';

export interface MintLimits {
  /** Per-IP cap on secrets minted in one window. */
  maxMintsPerWindow: number;
  windowMs: number;
  /** How long to wait for Sign-Speak before answering 504. */
  upstreamTimeoutMs: number;
}

export const DEFAULT_MINT_LIMITS: MintLimits = {
  maxMintsPerWindow: 10,
  windowMs: 60_000,
  upstreamTimeoutMs: 15_000,
};

export interface MintOptions extends RealtimeModels {
  /** Sign-Speak secret key. Undefined makes every request a 500 "not configured". */
  apiKey: string | undefined;
  /** Shared app token. Undefined also makes every request a 500: the route never runs open. */
  appToken: string | undefined;
  upstreamBaseUrl?: string;
  limits?: Partial<MintLimits>;
  fetchImpl?: typeof fetch;
  now?: () => number;
}

interface UpstreamSecret {
  client_secret?: { value?: unknown; expires_at?: unknown };
  ice_servers?: unknown;
  error?: { code?: unknown };
}

export function createRealtimeMintHandler(options: MintOptions): (request: Request) => Promise<Response> {
  const limits = { ...DEFAULT_MINT_LIMITS, ...options.limits };
  const upstream = (options.upstreamBaseUrl ?? 'https://api.sign-speak.com/v1').replace(/\/+$/, '');
  const now = options.now ?? Date.now;
  const windows = new Map<string, { start: number; mints: number }>();

  const overLimit = (ip: string): number | null => {
    const t = now();
    if (windows.size > 5000) {
      for (const [key, w] of windows) if (t - w.start >= limits.windowMs) windows.delete(key);
    }
    let w = windows.get(ip);
    if (!w || t - w.start >= limits.windowMs) {
      w = { start: t, mints: 0 };
      windows.set(ip, w);
    }
    w.mints += 1;
    return w.mints > limits.maxMintsPerWindow ? Math.max(1, Math.ceil((w.start + limits.windowMs - t) / 1000)) : null;
  };

  return async function handle(request: Request): Promise<Response> {
    if (request.method !== 'POST') return json(404, 'not_found', 'Not found.');

    const retryAfter = overLimit(clientIp(request));
    if (retryAfter !== null) {
      return json(429, 'rate_limited', 'Too many requests. Try again shortly.', { 'Retry-After': String(retryAfter) });
    }
    if (!options.apiKey || !options.appToken) {
      return json(500, 'proxy_not_configured', 'The server is missing its Sign-Speak key or app token.');
    }
    // Checked after the rate limit, so guesses at the token are limited too.
    if (!sameToken(request.headers.get(APP_TOKEN_HEADER) ?? '', options.appToken)) {
      return json(401, 'invalid_app_token', 'Missing or wrong app token.');
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), limits.upstreamTimeoutMs);
    try {
      const response = await (options.fetchImpl ?? fetch)(`${upstream}/realtime/client_secrets`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${options.apiKey}`, 'Content-Type': 'application/json' },
        // Built here only. Nothing from the incoming request is forwarded.
        body: JSON.stringify(realtimeClientSecretRequest({ model: options.model, interimModel: options.interimModel })),
        signal: controller.signal,
      });
      let parsed: UpstreamSecret | null = null;
      try {
        parsed = (await response.json()) as UpstreamSecret;
      } catch {
        // Handled below.
      }

      if (!response.ok) {
        // Pass on the status and Sign-Speak's error code (e.g. insufficient_credits,
        // realtime_disabled), but none of its message text or other fields.
        const code = typeof parsed?.error?.code === 'string' ? parsed.error.code : 'upstream_error';
        const retry = response.headers.get('retry-after');
        return json(response.status, code, 'Sign-Speak refused the request.', retry ? { 'Retry-After': retry } : {});
      }

      const value = parsed?.client_secret?.value;
      if (typeof value !== 'string' || !value) return json(502, 'bad_upstream_response', 'Unexpected answer from Sign-Speak.');
      // Copy named fields only, so nothing else Sign-Speak returns can leak through.
      const body = {
        client_secret: { value, expires_at: parsed?.client_secret?.expires_at ?? null },
        ice_servers: Array.isArray(parsed?.ice_servers) ? parsed.ice_servers : [],
      };
      return new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
      });
    } catch {
      return controller.signal.aborted
        ? json(504, 'upstream_timeout', 'Sign-Speak did not answer in time.')
        : json(502, 'upstream_unreachable', 'Could not reach Sign-Speak.');
    } finally {
      clearTimeout(timer);
    }
  };
}
