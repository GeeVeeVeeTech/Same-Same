/** @jest-environment node */
import { createSignSpeakProxy } from '../signSpeakProxy';

const KEY = 'test-secret-key';
const TOKEN = 'test-app-token';
const BASE = 'https://app.example/api/signspeak/';

function setup(overrides: Parameters<typeof createSignSpeakProxy>[0] | object = {}) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchImpl = jest.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(JSON.stringify({ id: 'slrtx_1', status: 'queued' }), {
      status: 202,
      headers: { 'request-id': 'req_9', 'set-cookie': 'a=b' },
    });
  }) as unknown as typeof fetch;
  const handle = createSignSpeakProxy({ apiKey: KEY, appToken: TOKEN, fetchImpl, ...overrides });
  return { handle, calls };
}

const post = (path: string, body = '{"model":"m","input":{"data":"QUJD","mime_type":"video/mp4"}}', headers: Record<string, string> = {}) =>
  new Request(BASE + path, { method: 'POST', body, headers: { 'Content-Type': 'application/json', 'X-App-Token': TOKEN, ...headers } });
const get = (path: string, headers: Record<string, string> = {}) =>
  new Request(BASE + path, { headers: { 'X-App-Token': TOKEN, ...headers } });

describe('Sign-Speak proxy', () => {
  it('forwards a recognition request with the server key and returns the answer', async () => {
    const { handle, calls } = setup();
    const response = await handle(post('sign/translations', undefined, { Authorization: 'Bearer from-client' }));

    expect(response.status).toBe(202);
    expect(await response.json()).toEqual({ id: 'slrtx_1', status: 'queued' });
    expect(calls[0].url).toBe('https://api.sign-speak.com/v1/sign/translations');
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe(`Bearer ${KEY}`);
    expect(response.headers.get('request-id')).toBe('req_9');
    expect(response.headers.get('set-cookie')).toBeNull();
  });

  it('forwards polling and cancel for a job id', async () => {
    const { handle, calls } = setup();
    expect((await handle(get('sign/translations/slrtx_abc-123'))).status).toBe(202);
    expect((await handle(new Request(BASE + 'sign/translations/slrtx_abc-123/cancel', { method: 'POST', headers: { 'X-App-Token': TOKEN } }))).status).toBe(202);
    expect(calls.map((c) => `${c.init.method} ${c.url}`)).toEqual([
      'GET https://api.sign-speak.com/v1/sign/translations/slrtx_abc-123',
      'POST https://api.sign-speak.com/v1/sign/translations/slrtx_abc-123/cancel',
    ]);
  });

  it.each([
    ['GET', 'sign/translations'],
    ['GET', 'sign/generations/gen_1'],
    ['POST', 'sign/generations'],
    ['GET', 'usage'],
    ['GET', 'admin/api_keys'],
    ['POST', 'files'],
    ['GET', 'sign/translations/a/b'],
    ['GET', 'sign/translations/..%2Fadmin'],
    ['DELETE', 'sign/translations/slrtx_1'],
    ['GET', ''],
  ])('answers 404 for %s %s without calling Sign-Speak', async (method, path) => {
    const { handle, calls } = setup();
    const response = await handle(new Request(BASE + path, { method }));
    expect(response.status).toBe(404);
    expect(calls).toHaveLength(0);
  });

  it('never returns the key, including in errors', async () => {
    const failing = setup({ fetchImpl: (async () => { throw new Error(`boom ${KEY}`); }) as unknown as typeof fetch });
    const responses = [
      await setup().handle(post('sign/translations')),
      await setup().handle(get('nope')),
      await failing.handle(get('sign/translations/slrtx_1')),
    ];
    expect(responses[2].status).toBe(502);
    for (const r of responses) {
      const text = await r.text();
      expect(text).not.toContain(KEY);
      expect(text).not.toContain(TOKEN);
      expect(JSON.stringify([...r.headers])).not.toContain(KEY);
    }
  });

  it('rejects oversized bodies, by header and by actual size', async () => {
    const { handle, calls } = setup({ limits: { maxBodyBytes: 100 } });
    expect((await handle(post('sign/translations', '{}', { 'Content-Length': '5000' }))).status).toBe(413);
    expect((await handle(post('sign/translations', JSON.stringify({ data: 'x'.repeat(500) })))).status).toBe(413);
    expect(calls).toHaveLength(0);
  });

  it('requires JSON for new recognitions', async () => {
    const { handle } = setup();
    expect((await handle(post('sign/translations', 'x', { 'Content-Type': 'text/plain' }))).status).toBe(400);
  });

  it('rate-limits per IP, with a stricter limit on new recognitions', async () => {
    let t = 0;
    const { handle } = setup({ now: () => t, limits: { maxRequestsPerWindow: 5, maxCreatesPerWindow: 2, windowMs: 1000 } });
    const from = (ip: string) => ({ 'cf-connecting-ip': ip });

    expect((await handle(post('sign/translations', undefined, from('1.1.1.1')))).status).toBe(202);
    expect((await handle(post('sign/translations', undefined, from('1.1.1.1')))).status).toBe(202);
    const blocked = await handle(post('sign/translations', undefined, from('1.1.1.1')));
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get('Retry-After')).toBe('1');

    // Another address is unaffected, and has its own total cap.
    for (let i = 0; i < 5; i++) expect((await handle(get('sign/translations/j', from('2.2.2.2')))).status).toBe(202);
    expect((await handle(get('sign/translations/j', from('2.2.2.2')))).status).toBe(429);

    // A new window clears the count.
    t = 1500;
    expect((await handle(post('sign/translations', undefined, from('1.1.1.1')))).status).toBe(202);
  });

  it('times out a slow upstream with 504', async () => {
    const fetchImpl = ((_url: string, init: RequestInit) =>
      new Promise((_, reject) => init.signal?.addEventListener('abort', () => reject(new Error('aborted'))))) as unknown as typeof fetch;
    const { handle } = setup({ fetchImpl, limits: { upstreamTimeoutMs: 20 } });
    expect((await handle(get('sign/translations/slrtx_1'))).status).toBe(504);
  });

  it('answers 500 when the server has no key, without calling out', async () => {
    const { handle, calls } = setup({ apiKey: undefined });
    const response = await handle(post('sign/translations'));
    expect(response.status).toBe(500);
    expect((await response.json()).error.code).toBe('proxy_not_configured');
    expect(calls).toHaveLength(0);
  });

  it('requires the shared app token', async () => {
    const { handle, calls } = setup();
    const missing = await handle(new Request(BASE + 'sign/translations/slrtx_1'));
    const wrong = await handle(get('sign/translations/slrtx_1', { 'X-App-Token': 'test-app-tokeX' }));
    const longer = await handle(get('sign/translations/slrtx_1', { 'X-App-Token': `${TOKEN}x` }));
    for (const r of [missing, wrong, longer]) {
      expect(r.status).toBe(401);
      expect((await r.json()).error.code).toBe('invalid_app_token');
    }
    expect(calls).toHaveLength(0);
    expect((await handle(get('sign/translations/slrtx_1'))).status).toBe(202);
  });

  it('does not forward the app token to Sign-Speak', async () => {
    const { handle, calls } = setup();
    await handle(post('sign/translations'));
    expect(JSON.stringify(calls[0].init.headers)).not.toContain(TOKEN);
  });

  it('never runs open: with no app token configured it answers 500', async () => {
    const { handle, calls } = setup({ appToken: undefined });
    expect((await handle(post('sign/translations'))).status).toBe(500);
    expect(calls).toHaveLength(0);
  });

  it('rate-limits wrong-token guesses too', async () => {
    const { handle } = setup({ limits: { maxRequestsPerWindow: 2 } });
    const guess = () => handle(get('sign/translations/slrtx_1', { 'X-App-Token': 'nope', 'cf-connecting-ip': '9.9.9.9' }));
    expect((await guess()).status).toBe(401);
    expect((await guess()).status).toBe(401);
    expect((await guess()).status).toBe(429);
  });
});
