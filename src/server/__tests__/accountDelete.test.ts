/** @jest-environment node */
import { apiBaseFrom } from '@/services/apiBase';

import { createAccountDeleteHandler } from '../accountDelete';

const BASE = 'https://ref.supabase.co';
const KEY = 'service-role-test-key';
const USER = '0b7c4d6e-1111-4222-8333-444455556666';
const URL = 'https://app.example/api/account/delete';

function setup(respond: (url: string, init: RequestInit) => Response, options: { supabaseUrl?: string; serviceRoleKey?: string } = { supabaseUrl: BASE, serviceRoleKey: KEY }) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchImpl = jest.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return respond(url, init);
  }) as unknown as typeof fetch;
  return { handle: createAccountDeleteHandler({ ...options, fetchImpl }), calls };
}

const post = (headers: Record<string, string> = { Authorization: 'Bearer user-token' }) => new Request(URL, { method: 'POST', headers });
const ok = (url: string) => (url.endsWith('/auth/v1/user') ? Response.json({ id: USER }) : new Response('{}', { status: 200 }));

describe('account deletion route', () => {
  it('deletes the user the token belongs to, with the service key', async () => {
    const { handle, calls } = setup(ok);
    const response = await handle(post());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ deleted: true });
    expect(calls.map((c) => [c.init.method ?? 'GET', c.url])).toEqual([
      ['GET', `${BASE}/auth/v1/user`],
      ['DELETE', `${BASE}/auth/v1/admin/users/${USER}`],
    ]);
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe('Bearer user-token');
    expect((calls[1].init.headers as Record<string, string>).Authorization).toBe(`Bearer ${KEY}`);
  });

  it('ignores any user id in the request: only the token decides', async () => {
    const { handle, calls } = setup(ok);
    await handle(new Request(`${URL}?id=someone-else`, { method: 'POST', headers: { Authorization: 'Bearer user-token' }, body: '{"id":"someone-else"}' }));
    expect(calls[1].url).toBe(`${BASE}/auth/v1/admin/users/${USER}`);
  });

  it('answers 401 with no token, and for a token Supabase rejects, without deleting', async () => {
    const none = setup(ok);
    expect((await none.handle(post({}))).status).toBe(401);
    expect(none.calls).toHaveLength(0);

    const bad = setup(() => new Response('{}', { status: 401 }));
    expect((await bad.handle(post())).status).toBe(401);
    expect(bad.calls).toHaveLength(1);
  });

  it('does not delete when the user id is not a uuid', async () => {
    const { handle, calls } = setup(() => Response.json({ id: '../../admin' }));
    expect((await handle(post())).status).toBe(502);
    expect(calls).toHaveLength(1);
  });

  it('treats an account that is already gone as deleted', async () => {
    const { handle } = setup((url) => (url.endsWith('/user') ? Response.json({ id: USER }) : new Response('{}', { status: 404 })));
    expect((await handle(post())).status).toBe(200);
  });

  it('answers 502 when the delete fails or Supabase cannot be reached', async () => {
    const failing = setup((url) => (url.endsWith('/user') ? Response.json({ id: USER }) : new Response('{}', { status: 500 })));
    expect((await failing.handle(post())).status).toBe(502);
    const down = setup(() => {
      throw new Error('offline');
    });
    expect((await down.handle(post())).status).toBe(502);
  });

  it('answers 500 when the server has no key, and never returns the key', async () => {
    const { handle, calls } = setup(ok, { supabaseUrl: BASE });
    expect((await handle(post())).status).toBe(500);
    expect(calls).toHaveLength(0);

    const failing = setup(() => new Response(`{"msg":"${KEY}"}`, { status: 500 }));
    expect(await (await failing.handle(post())).text()).not.toContain(KEY);
  });

  it('accepts POST only', async () => {
    const { handle } = setup(ok);
    expect((await handle(new Request(URL, { method: 'GET' }))).status).toBe(405);
  });
});

describe('apiBaseFrom', () => {
  it('uses the explicit address first', () => {
    expect(apiBaseFrom('https://api.example/', 'https://x.expo.app/api/signspeak', false)).toBe('https://api.example');
  });

  it('otherwise takes /api/signspeak off the proxy address', () => {
    expect(apiBaseFrom(undefined, 'https://same-same.expo.app/api/signspeak/', false)).toBe('https://same-same.expo.app');
    expect(apiBaseFrom('', '/api/signspeak', true)).toBe('');
  });

  it('falls back to the page origin on web and to nothing on phones', () => {
    expect(apiBaseFrom(undefined, undefined, true)).toBe('');
    expect(apiBaseFrom(undefined, undefined, false)).toBeNull();
    expect(apiBaseFrom(undefined, 'https://elsewhere.example/proxy', false)).toBeNull();
  });
});
