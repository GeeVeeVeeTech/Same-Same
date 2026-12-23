/**
 * The server's own access to Supabase, over its REST and Auth HTTP APIs with
 * the service role key. API routes only: the key must never reach the app.
 */

export interface SupabaseServerOptions {
  /** https://<project-ref>.supabase.co */
  supabaseUrl?: string;
  /** Server only. Supabase "service_role" / secret key. */
  serviceRoleKey?: string;
  fetchImpl?: typeof fetch;
}

export interface SupabaseServer {
  /** GET, POST or PATCH on /rest/v1/<path>. */
  rest(path: string, init?: RequestInit): Promise<Response>;
  /** The id of the user an access token belongs to, or null when Supabase rejects it. Throws when it cannot be checked. */
  userIdFor(accessToken: string): Promise<string | null>;
}

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Null when the server has no address or no key. */
export function createSupabaseServer(options: SupabaseServerOptions): SupabaseServer | null {
  const base = options.supabaseUrl?.trim().replace(/\/+$/, '');
  const key = options.serviceRoleKey?.trim();
  if (!base || !key) return null;
  const fetchImpl = options.fetchImpl ?? fetch;
  return {
    rest: (path, init = {}) =>
      fetchImpl(`${base}/rest/v1/${path}`, {
        ...init,
        headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', ...(init.headers as Record<string, string>) },
      }),
    async userIdFor(accessToken) {
      const response = await fetchImpl(`${base}/auth/v1/user`, { headers: { apikey: key, Authorization: `Bearer ${accessToken}` } });
      if (response.status === 401 || response.status === 403) return null;
      if (!response.ok) throw new Error(`Supabase Auth answered ${response.status}`);
      const user = (await response.json()) as { id?: unknown };
      if (typeof user.id !== 'string' || !UUID.test(user.id)) throw new Error('Supabase Auth returned no user id');
      return user.id;
    },
  };
}

/** The token from `Authorization: Bearer <token>`, or null. */
export function bearerToken(request: Request): string | null {
  return /^Bearer\s+(.+)$/i.exec(request.headers.get('authorization') ?? '')?.[1]?.trim() || null;
}
