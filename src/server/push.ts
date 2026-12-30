/**
 * Push notifications, server side: which phone belongs to which player, and
 * sending through the Expo push service.
 *
 *   POST /api/push/register    { token, platform }   this phone gets the caller's notifications
 *   POST /api/push/unregister  { token }             it stops (sign-out)
 *
 * A token is an Expo push token. It names one install of the app on one phone,
 * and belongs to one player at a time: registering it again moves it to the
 * caller. Tokens are kept in the push_tokens table, which clients cannot reach.
 *
 * Sending never throws and never holds a request up for long: a notification
 * is a courtesy, and the match it is about must go on without it.
 */

export type PushPlatform = 'ios' | 'android';

export interface PushMessage {
  title: string;
  body: string;
  /** Read by the app when the notification is tapped. `url` is the screen to open. */
  data: { url: string };
}

export interface PushStore {
  /** Gives the token to this player, taking it from whoever had it. */
  saveToken(userId: string, token: string, platform: PushPlatform): Promise<void>;
  /** Forgets the token, if it is this player's. */
  removeToken(userId: string, token: string): Promise<void>;
  tokensFor(userIds: string[]): Promise<string[]>;
  /** Forgets tokens the push service says are dead. */
  dropTokens(tokens: string[]): Promise<void>;
}

/** The Android channel the app creates (src/services/push.ts) and these messages are sent on. */
export const PUSH_CHANNEL = 'matches';
export const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
/** The most messages the push service takes in one request. */
export const PUSH_BATCH = 100;
const SEND_TIMEOUT_MS = 4000;
const MAX_PUSH_BYTES = 1000;

export function isExpoPushToken(value: unknown): value is string {
  return typeof value === 'string' && /^Expo(nent)?PushToken\[[A-Za-z0-9_-]{1,200}\]$/.test(value);
}

function reply(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
}

function fail(status: number, code: string, message: string): Response {
  return reply(status, { error: { type: 'push_error', code, message } });
}

export interface PushOptions {
  /** Null when the server has no database access configured. */
  store: PushStore | null;
  /** The id of the signed-in caller, or null. Throws when it cannot be checked. */
  authenticate: (request: Request) => Promise<string | null>;
}

export function createPushHandlers({ store, authenticate }: PushOptions) {
  const read = async (request: Request): Promise<{ userId: string; body: Record<string, unknown>; db: PushStore } | Response> => {
    if (request.method !== 'POST') return fail(405, 'method_not_allowed', 'Use POST.');
    if (!store) return fail(500, 'not_configured', 'Notifications are not set up on this server.');
    let userId: string | null;
    try {
      userId = await authenticate(request);
    } catch {
      return fail(502, 'upstream_error', 'Could not check your session.');
    }
    if (!userId) return fail(401, 'unauthorized', 'Sign in first.');
    try {
      const text = await request.text();
      if (text.length > MAX_PUSH_BYTES) return fail(413, 'payload_too_large', 'That is too much to send.');
      const body = JSON.parse(text) as unknown;
      if (typeof body !== 'object' || body === null || Array.isArray(body)) return fail(400, 'bad_request', 'Send a JSON object.');
      if (!isExpoPushToken((body as Record<string, unknown>).token)) return fail(400, 'bad_request', 'token must be an Expo push token.');
      return { userId, body: body as Record<string, unknown>, db: store };
    } catch {
      return fail(400, 'bad_request', 'Send JSON.');
    }
  };

  return {
    async register(request: Request): Promise<Response> {
      const call = await read(request);
      if (call instanceof Response) return call;
      const { platform, token } = call.body;
      if (platform !== 'ios' && platform !== 'android') return fail(400, 'bad_request', 'platform must be "ios" or "android".');
      try {
        await call.db.saveToken(call.userId, token as string, platform);
        return reply(200, { ok: true });
      } catch {
        return fail(502, 'upstream_error', 'Notifications could not be turned on. Try again.');
      }
    },

    async unregister(request: Request): Promise<Response> {
      const call = await read(request);
      if (call instanceof Response) return call;
      try {
        await call.db.removeToken(call.userId, call.body.token as string);
        return reply(200, { ok: true });
      } catch {
        return fail(502, 'upstream_error', 'Notifications could not be turned off. Try again.');
      }
    },
  };
}

export interface PushSenderOptions {
  store: PushStore;
  /** Optional. Needed only when "enhanced security for push notifications" is on for the Expo project. */
  accessToken?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

/** Sends one message to every phone of the given players. Never throws. */
export function createPushSender({ store, accessToken, fetchImpl = fetch, timeoutMs = SEND_TIMEOUT_MS }: PushSenderOptions) {
  return async function send(userIds: string[], message: PushMessage): Promise<void> {
    try {
      if (userIds.length === 0) return;
      const tokens = (await store.tokensFor(userIds)).filter(isExpoPushToken);
      const dead: string[] = [];
      for (let i = 0; i < tokens.length; i += PUSH_BATCH) {
        const batch = tokens.slice(i, i + PUSH_BATCH);
        const abort = new AbortController();
        const timer = setTimeout(() => abort.abort(), timeoutMs);
        try {
          const response = await fetchImpl(EXPO_PUSH_URL, {
            method: 'POST',
            headers: {
              Accept: 'application/json',
              'Content-Type': 'application/json',
              ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
            },
            body: JSON.stringify(batch.map((to) => ({ to, ...message, sound: 'default', channelId: PUSH_CHANNEL }))),
            signal: abort.signal,
          });
          if (!response.ok) continue;
          // One ticket per message, in order. A phone that no longer has the app is reported here.
          const tickets = ((await response.json()) as { data?: { status?: string; details?: { error?: string } }[] }).data;
          if (!Array.isArray(tickets)) continue;
          tickets.forEach((ticket, n) => {
            if (ticket?.status === 'error' && ticket.details?.error === 'DeviceNotRegistered' && batch[n]) dead.push(batch[n]);
          });
        } catch {
          // This batch is lost. The players see the match when they next open the app.
        } finally {
          clearTimeout(timer);
        }
      }
      if (dead.length > 0) await store.dropTokens(dead);
    } catch {
      // As above.
    }
  };
}
