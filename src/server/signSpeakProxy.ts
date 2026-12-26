/**
 * Server-side proxy for Sign-Speak, used by app/api/signspeak/[...path]+api.ts.
 *
 * The app calls this instead of Sign-Speak, so the secret key stays on the
 * server. This module never reads the environment itself and never puts the
 * key in a response; the route file passes the key in.
 *
 * Callers must send the shared app token. That token ships inside the app, so it
 * is not real security: it stops drive-by use of the URL, nothing more.
 *
 * Only the endpoints the app uses are forwarded. Everything else is a 404.
 */

export interface ProxyLimits {
  /** Largest request body accepted, in bytes. */
  maxBodyBytes: number;
  /** Per-IP cap on all requests in one window (polling included). */
  maxRequestsPerWindow: number;
  /** Per-IP cap on new recognitions in one window. These are the calls that cost money. */
  maxCreatesPerWindow: number;
  windowMs: number;
  /** How long to wait for Sign-Speak before answering 504. */
  upstreamTimeoutMs: number;
}

/**
 * Clips are at most 8 seconds of 480p video with no audio (a few MB), sent as
 * base64 inside JSON (about 4/3 the size). 25 MB leaves generous headroom.
 */
export const DEFAULT_PROXY_LIMITS: ProxyLimits = {
  maxBodyBytes: 25 * 1024 * 1024,
  // One recognition is 1 create plus up to ~45 one-second polls.
  maxRequestsPerWindow: 300,
  maxCreatesPerWindow: 10,
  windowMs: 60_000,
  upstreamTimeoutMs: 30_000,
};

export interface ProxyOptions {
  /** Sign-Speak secret key. Undefined makes every request a 500 "not configured". */
  apiKey: string | undefined;
  /**
   * Shared app token. Callers must send it in the X-App-Token header.
   * Undefined also makes every request a 500: the proxy never runs open.
   */
  appToken: string | undefined;
  upstreamBaseUrl?: string;
  limits?: Partial<ProxyLimits>;
  fetchImpl?: typeof fetch;
  now?: () => number;
}

interface AllowedRoute {
  method: 'GET' | 'POST';
  pattern: RegExp;
  /** Counts against the stricter "create" limit. */
  create?: boolean;
  hasBody?: boolean;
}

const ID = '[A-Za-z0-9_-]{1,128}';

/** The allowlist: sign language recognition only. */
export const ALLOWED_ROUTES: readonly AllowedRoute[] = [
  { method: 'POST', pattern: /^sign\/translations$/, create: true, hasBody: true },
  { method: 'GET', pattern: new RegExp(`^sign/translations/${ID}$`) },
  { method: 'POST', pattern: new RegExp(`^sign/translations/${ID}/cancel$`) },
];

/** Where the route is mounted. The rest of the path is the Sign-Speak path. */
export const PROXY_MOUNT = '/api/signspeak/';
export const APP_TOKEN_HEADER = 'X-App-Token';

/** Compares without stopping at the first difference, so timing does not leak the token. */
export function sameToken(given: string, expected: string): boolean {
  let diff = given.length ^ expected.length;
  for (let i = 0; i < expected.length; i++) diff |= (given.charCodeAt(i) || 0) ^ expected.charCodeAt(i);
  return diff === 0;
}

export function json(status: number, code: string, message: string, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify({ error: { type: 'proxy_error', code, message } }), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers },
  });
}

export function clientIp(request: Request): string {
  const h = request.headers;
  return (
    h.get('cf-connecting-ip') ||
    h.get('x-real-ip') ||
    h.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    'unknown'
  );
}

/**
 * Builds the request handler. Rate-limit state lives in memory, so it is per
 * server instance: a simple brake on abuse, not a precise global quota.
 */
export function createSignSpeakProxy(options: ProxyOptions): (request: Request) => Promise<Response> {
  const limits = { ...DEFAULT_PROXY_LIMITS, ...options.limits };
  const upstream = (options.upstreamBaseUrl ?? 'https://api.sign-speak.com/v1').replace(/\/+$/, '');
  const now = options.now ?? Date.now;
  const windows = new Map<string, { start: number; requests: number; creates: number }>();

  const overLimit = (ip: string, isCreate: boolean): number | null => {
    const t = now();
    if (windows.size > 5000) {
      for (const [key, w] of windows) if (t - w.start >= limits.windowMs) windows.delete(key);
    }
    let w = windows.get(ip);
    if (!w || t - w.start >= limits.windowMs) {
      w = { start: t, requests: 0, creates: 0 };
      windows.set(ip, w);
    }
    w.requests += 1;
    if (isCreate) w.creates += 1;
    const blocked = w.requests > limits.maxRequestsPerWindow || w.creates > limits.maxCreatesPerWindow;
    return blocked ? Math.max(1, Math.ceil((w.start + limits.windowMs - t) / 1000)) : null;
  };

  return async function handle(request: Request): Promise<Response> {
    const { pathname } = new URL(request.url);
    const at = pathname.indexOf(PROXY_MOUNT);
    const path = at === -1 ? '' : pathname.slice(at + PROXY_MOUNT.length).replace(/\/+$/, '');
    const route = ALLOWED_ROUTES.find((r) => r.method === request.method && r.pattern.test(path));
    if (!route) return json(404, 'not_found', 'Not found.');

    const retryAfter = overLimit(clientIp(request), route.create === true);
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

    let body: ArrayBuffer | undefined;
    if (route.hasBody) {
      const declared = Number(request.headers.get('content-length') ?? '0');
      if (declared > limits.maxBodyBytes) return json(413, 'payload_too_large', 'The clip is too large.');
      if (!(request.headers.get('content-type') ?? '').toLowerCase().includes('application/json')) {
        return json(400, 'invalid_content_type', 'Send application/json.');
      }
      body = await request.arrayBuffer();
      // Content-Length can be missing or wrong, so check what actually arrived.
      if (body.byteLength > limits.maxBodyBytes) return json(413, 'payload_too_large', 'The clip is too large.');
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), limits.upstreamTimeoutMs);
    try {
      const response = await (options.fetchImpl ?? fetch)(`${upstream}/${path}`, {
        method: route.method,
        headers: {
          Authorization: `Bearer ${options.apiKey}`,
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body,
        signal: controller.signal,
      });
      // Pass through the status and JSON body. Only safe, useful headers are copied.
      const headers: Record<string, string> = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
      for (const name of ['retry-after', 'request-id']) {
        const value = response.headers.get(name);
        if (value) headers[name] = value;
      }
      return new Response(await response.text(), { status: response.status, headers });
    } catch {
      return controller.signal.aborted
        ? json(504, 'upstream_timeout', 'Sign-Speak did not answer in time.')
        : json(502, 'upstream_unreachable', 'Could not reach Sign-Speak.');
    } finally {
      clearTimeout(timer);
    }
  };
}

/** Browser dev servers (`npx expo start --web`), on any port. */
const LOCAL_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

/**
 * Reads SIGN_SPEAK_ALLOWED_ORIGINS: a comma-separated list of origins, e.g.
 * "https://same-same.example, https://*.on.expo.app".
 *
 * `*` stands for one or more host name labels, so "https://*.on.expo.app"
 * allows every Expo tunnel address. Use a wildcard only on a development
 * deployment. An entry must start with http:// or https:// and name a host: a
 * bare "*" is ignored, so the variable cannot open the proxy to every origin.
 */
export function parseAllowedOrigins(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, '').toLowerCase())
    .filter((o) => /^https?:\/\/(\*\.)?[a-z0-9-]+(\.[a-z0-9-]+)*(:\d+)?$/.test(o));
}

function originAllowed(origin: string, allowedOrigins: readonly string[]): boolean {
  const lower = origin.toLowerCase();
  return allowedOrigins.some((entry) => {
    if (!entry.includes('*')) return entry === lower;
    const pattern = entry.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace('*', '[a-z0-9-]+(?:\\.[a-z0-9-]+)*');
    return new RegExp(`^${pattern}$`).test(lower);
  });
}

/**
 * True when the host has replaced the caller's origin with the proxy's own.
 * EAS Hosting does this: a page on another site arrives with Origin set to the
 * address it called and `Sec-Fetch-Site: cross-site`. A browser never sends
 * that pair itself, since a cross-site page has a different origin.
 */
function callerOriginHidden(request: Request, origin: string): boolean {
  if (origin === '' || request.headers.get('sec-fetch-site') !== 'cross-site') return false;
  const own = new Set<string>();
  try {
    own.add(new URL(request.url).host);
  } catch {
    // No usable URL: fall back to the host headers.
  }
  for (const name of ['host', 'x-forwarded-host']) {
    const value = request.headers.get(name)?.trim().toLowerCase();
    if (value) own.add(value);
  }
  try {
    return own.has(new URL(origin).host);
  } catch {
    return false;
  }
}

/**
 * Lets a web page on another origin call a route (CORS).
 *
 * A browser only needs this when the page and the proxy are on different
 * origins: the web app on localhost calling a deployed proxy, or a web app
 * hosted somewhere other than the proxy. The same origin and the native apps
 * never need it. Allowed: localhost on any port, plus `allowedOrigins`
 * (from parseAllowedOrigins).
 *
 * EAS Hosting hides the caller's origin: it replaces the Origin header with the
 * proxy's own address and marks the request `Sec-Fetch-Site: cross-site`. There
 * the list cannot be checked entry by entry, so it works as a switch: a
 * deployment with any allowed origin configured answers every other origin
 * (`Access-Control-Allow-Origin: *`), and one with none refuses them all,
 * localhost included.
 *
 * This is not access control. The app token is; anything that is not a browser
 * ignores CORS. A preflight (OPTIONS) is answered here and never reaches `handle`.
 */
export function withCors(
  handle: (request: Request) => Promise<Response>,
  allowedOrigins: readonly string[] = [],
): (request: Request) => Promise<Response> {
  return async (request) => {
    const origin = request.headers.get('origin') ?? '';
    const hidden = callerOriginHidden(request, origin);
    const allowed = hidden
      ? allowedOrigins.length > 0
      : origin !== '' && (LOCAL_ORIGIN.test(origin) || originAllowed(origin, allowedOrigins));
    const allowOrigin = hidden ? '*' : origin;
    if (request.method === 'OPTIONS') {
      if (!allowed) return json(403, 'origin_not_allowed', 'This origin may not call the proxy.');
      return new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': allowOrigin,
          'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
          'Access-Control-Allow-Headers': `Content-Type, Authorization, ${APP_TOKEN_HEADER}`,
          'Access-Control-Max-Age': '600',
          Vary: 'Origin',
        },
      });
    }
    const response = await handle(request);
    if (!allowed) return response;
    const headers = new Headers(response.headers);
    headers.set('Access-Control-Allow-Origin', allowOrigin);
    headers.set('Access-Control-Expose-Headers', 'Retry-After, request-id');
    headers.set('Vary', 'Origin');
    return new Response(response.body, { status: response.status, headers });
  };
}
