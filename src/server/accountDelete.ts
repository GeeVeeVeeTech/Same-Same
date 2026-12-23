/**
 * POST /api/account/delete: deletes the caller's own account.
 *
 * Apple requires an app that creates accounts to let people delete them from
 * inside the app. Deleting an auth user needs the Supabase service role key,
 * which must never be in the app, so it happens here:
 *
 *   1. The app sends its session token:  Authorization: Bearer <access token>
 *   2. Supabase Auth says whose token it is. The id is never taken from the request.
 *   3. That user is deleted with the service role key. Their profile row goes
 *      with them (on delete cascade).
 *
 * The key is read from the server environment and never returned.
 */

export interface AccountDeleteOptions {
  /** https://<project-ref>.supabase.co */
  supabaseUrl?: string;
  /** Server only. Supabase "service_role" / secret key. */
  serviceRoleKey?: string;
  fetchImpl?: typeof fetch;
}

function json(status: number, code: string, message: string): Response {
  return new Response(JSON.stringify({ error: { type: 'account_error', code, message } }), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function createAccountDeleteHandler(options: AccountDeleteOptions): (request: Request) => Promise<Response> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const base = options.supabaseUrl?.trim().replace(/\/+$/, '');
  const key = options.serviceRoleKey?.trim();

  return async (request) => {
    if (request.method !== 'POST') return json(405, 'method_not_allowed', 'Use POST.');
    if (!base || !key) return json(500, 'not_configured', 'Account deletion is not set up on this server.');

    const token = /^Bearer\s+(.+)$/i.exec(request.headers.get('authorization') ?? '')?.[1]?.trim();
    if (!token) return json(401, 'unauthorized', 'Sign in first.');

    try {
      // Whose token is this? Supabase Auth checks its signature and expiry.
      const who = await fetchImpl(`${base}/auth/v1/user`, { headers: { apikey: key, Authorization: `Bearer ${token}` } });
      if (who.status === 401 || who.status === 403) return json(401, 'unauthorized', 'Your session has expired. Sign in again.');
      if (!who.ok) return json(502, 'upstream_error', 'Could not check your session.');
      const user = (await who.json()) as { id?: unknown };
      if (typeof user.id !== 'string' || !UUID.test(user.id)) return json(502, 'upstream_error', 'Could not check your session.');

      const removed = await fetchImpl(`${base}/auth/v1/admin/users/${user.id}`, {
        method: 'DELETE',
        headers: { apikey: key, Authorization: `Bearer ${key}` },
      });
      // 404: already gone, which is what was asked for.
      if (!removed.ok && removed.status !== 404) return json(502, 'upstream_error', 'The account could not be deleted. Try again.');
      return new Response(JSON.stringify({ deleted: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
      });
    } catch {
      return json(502, 'upstream_unreachable', 'Could not reach the account service.');
    }
  };
}
