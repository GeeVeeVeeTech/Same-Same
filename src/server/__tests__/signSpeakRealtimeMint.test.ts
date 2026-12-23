/** @jest-environment node */
import { parseAllowedOrigins, withCors } from '../signSpeakProxy';
import { createRealtimeMintHandler } from '../signSpeakRealtimeMint';

const KEY = 's8k_sk_test-secret-key';
const TOKEN = 'test-app-token';
const URL = 'https://app.example/api/signspeak/realtime/client_secrets';

const UPSTREAM = {
  id: 'rtcs_1',
  object: 'realtime.client_secret',
  client_secret: { value: 's8k_cs_abc', expires_at: 1796161130 },
  session: { modalities: ['slr'] },
  ice_servers: [{ urls: 'turn:turn.example:3478', username: 'u', credential: 'c' }],
  account: { secret_key: KEY },
};

function setup(overrides: Partial<Parameters<typeof createRealtimeMintHandler>[0]> = {}, upstream: () => Response = () => Response.json(UPSTREAM, { status: 201 })) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchImpl = jest.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return upstream();
  }) as unknown as typeof fetch;
  const handle = createRealtimeMintHandler({ apiKey: KEY, appToken: TOKEN, fetchImpl, ...overrides });
  return { handle, calls };
}

const post = (headers: Record<string, string> = { 'X-App-Token': TOKEN }, body?: string) =>
  new Request(URL, { method: 'POST', body, headers: body ? { 'Content-Type': 'application/json', ...headers } : headers });

const EXPECTED_BODY = {
  expires_after_seconds: 60,
  session: {
    modalities: ['slr'],
    slr: { model: 'iris.5.glance', fps: 30, interim: { model: 'iris.5.glimpse', rate_hz: 3 } },
  },
};

describe('realtime client secret route', () => {
  it('mints with the server key and the fixed session config', async () => {
    const { handle, calls } = setup();
    const response = await handle(post());

    expect(response.status).toBe(200);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('https://api.sign-speak.com/v1/realtime/client_secrets');
    expect(calls[0].init.method).toBe('POST');
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe(`Bearer ${KEY}`);
    expect(JSON.parse(calls[0].init.body as string)).toEqual(EXPECTED_BODY);
  });

  it('returns only the client secret, its expiry and the ICE servers', async () => {
    const { handle } = setup();
    const response = await handle(post());
    expect(await response.json()).toEqual({
      client_secret: { value: 's8k_cs_abc', expires_at: 1796161130 },
      ice_servers: UPSTREAM.ice_servers,
    });
    expect(response.headers.get('cache-control')).toBe('no-store');
  });

  it('never returns the secret key, in the body or the headers', async () => {
    const { handle } = setup();
    for (const request of [post(), post({}), post({ 'X-App-Token': 'wrong' })]) {
      const response = await handle(request);
      const headers = [...response.headers.entries()].flat().join(' ');
      expect((await response.text()) + headers).not.toContain(KEY);
    }
    // Also when Sign-Speak answers with an error that echoes it.
    const failing = setup({}, () => Response.json({ error: { code: 'invalid_api_key', message: `bad key ${KEY}` } }, { status: 401 }));
    const response = await failing.handle(post());
    expect(response.status).toBe(401);
    expect(await response.text()).not.toContain(KEY);
  });

  it.each([
    ['no token', {}],
    ['a wrong token', { 'X-App-Token': 'nope' }],
    ['the Sign-Speak key as the token', { 'X-App-Token': KEY }],
  ])('refuses %s with 401 and does not call Sign-Speak', async (_name, headers) => {
    const { handle, calls } = setup();
    const response = await handle(post(headers));
    expect(response.status).toBe(401);
    expect(calls).toHaveLength(0);
  });

  it('ignores any session config the caller sends', async () => {
    const { handle, calls } = setup();
    const attempt = JSON.stringify({
      expires_after_seconds: 600,
      session: { modalities: ['slr', 'slg', 'asr'], slr: { model: 'iris.5.gaze', fps: 15, continuous: true } },
      model: 'iris.5.gaze',
    });
    const response = await handle(
      new Request(`${URL}?model=iris.5.gaze&modalities=slg`, {
        method: 'POST',
        body: attempt,
        headers: { 'Content-Type': 'application/json', 'X-App-Token': TOKEN, 'Sign-Speak-Beta': 'slr-continuous', Authorization: 'Bearer from-client' },
      }),
    );
    expect(response.status).toBe(200);
    expect(JSON.parse(calls[0].init.body as string)).toEqual(EXPECTED_BODY);
    expect(calls[0].url).toBe('https://api.sign-speak.com/v1/realtime/client_secrets');
    expect(calls[0].init.headers).toEqual({ Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' });
  });

  it('lets the server choose the models', async () => {
    const { handle, calls } = setup({ model: 'iris.5.view', interimModel: 'iris.5.glance' });
    await handle(post());
    const { session } = JSON.parse(calls[0].init.body as string);
    expect(session.slr.model).toBe('iris.5.view');
    expect(session.slr.interim).toEqual({ model: 'iris.5.glance', rate_hz: 3 });
    expect(session.modalities).toEqual(['slr']);
  });

  it('limits minting per IP', async () => {
    let t = 1_000;
    const { handle, calls } = setup({ now: () => t });
    const from = (ip: string) => post({ 'X-App-Token': TOKEN, 'x-forwarded-for': ip });
    for (let i = 0; i < 10; i++) expect((await handle(from('1.1.1.1'))).status).toBe(200);

    const blocked = await handle(from('1.1.1.1'));
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get('retry-after'))).toBeGreaterThan(0);
    expect(calls).toHaveLength(10);

    expect((await handle(from('2.2.2.2'))).status).toBe(200); // another caller is unaffected
    t += 60_000;
    expect((await handle(from('1.1.1.1'))).status).toBe(200); // a new window
  });

  it('counts wrong-token attempts against the limit', async () => {
    const { handle } = setup({ limits: { maxMintsPerWindow: 2 } });
    expect((await handle(post({ 'X-App-Token': 'x' }))).status).toBe(401);
    expect((await handle(post({ 'X-App-Token': 'x' }))).status).toBe(401);
    expect((await handle(post())).status).toBe(429);
  });

  it('answers 500 when the key or token is not configured', async () => {
    for (const missing of [{ apiKey: undefined }, { appToken: undefined }]) {
      const { handle, calls } = setup(missing);
      const response = await handle(post());
      expect(response.status).toBe(500);
      expect(calls).toHaveLength(0);
    }
  });

  it('passes on the status and error code when Sign-Speak refuses', async () => {
    const { handle } = setup({}, () => Response.json({ error: { type: 'billing', code: 'insufficient_credits', message: 'x' } }, { status: 402 }));
    const response = await handle(post());
    expect(response.status).toBe(402);
    expect((await response.json()).error.code).toBe('insufficient_credits');
  });

  it('answers 502 when Sign-Speak returns no secret, and 404 for other methods', async () => {
    const { handle } = setup({}, () => Response.json({ id: 'x' }, { status: 201 }));
    expect((await handle(post())).status).toBe(502);
    expect((await handle(new Request(URL, { headers: { 'X-App-Token': TOKEN } }))).status).toBe(404);
  });
});

describe('cross-origin access (web app on another origin)', () => {
  const cors = (allowed?: string) => {
    const { handle, calls } = setup();
    return { handle: withCors(handle, parseAllowedOrigins(allowed)), calls };
  };
  const preflight = (origin: string) =>
    new Request(URL, {
      method: 'OPTIONS',
      headers: { Origin: origin, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'x-app-token' },
    });

  it.each(['http://localhost:8081', 'http://127.0.0.1:19006', 'https://game.example'])('answers the preflight for %s', async (origin) => {
    const { handle, calls } = cors('https://game.example/, https://other.example');
    const response = await handle(preflight(origin));
    expect(response.status).toBe(204);
    expect(response.headers.get('access-control-allow-origin')).toBe(origin);
    expect(response.headers.get('access-control-allow-headers')).toContain('X-App-Token');
    expect(response.headers.get('access-control-allow-methods')).toContain('POST');
    expect(calls).toHaveLength(0);
  });

  it.each(['https://evil.example', 'http://localhost.evil.example', 'https://game.example.evil.example'])(
    'refuses the preflight for %s',
    async (origin) => {
      const { handle, calls } = cors('https://game.example');
      const response = await handle(preflight(origin));
      expect(response.status).toBe(403);
      expect(response.headers.get('access-control-allow-origin')).toBeNull();
      expect(calls).toHaveLength(0);
    },
  );

  it('allows a wildcard host for development tunnels, and nothing wider', async () => {
    const { handle } = cors('https://*.on.expo.app');
    const ok = ['https://c-someone-anonymous-8081.on.expo.app', 'https://a.b.on.expo.app'];
    const no = ['https://on.expo.app', 'https://evil.example', 'https://x.on.expo.app.evil.example', 'http://x.on.expo.app', 'https://x.on.expo.app:444'];
    for (const origin of ok) expect((await handle(preflight(origin))).status).toBe(204);
    for (const origin of no) expect((await handle(preflight(origin))).status).toBe(403);
  });

  describe('on EAS Hosting, which replaces Origin with the proxy address', () => {
    const hosted = (method: string) =>
      new Request(URL, {
        method,
        headers: { Origin: 'https://app.example', 'Sec-Fetch-Site': 'cross-site', 'X-App-Token': TOKEN },
      });

    it('answers every other origin when any allowed origin is configured', async () => {
      const { handle, calls } = cors('https://*.on.expo.app');
      const response = await handle(hosted('OPTIONS'));
      expect(response.status).toBe(204);
      expect(response.headers.get('access-control-allow-origin')).toBe('*');
      expect(calls).toHaveLength(0);
      const minted = await handle(hosted('POST'));
      expect(minted.status).toBe(200);
      expect(minted.headers.get('access-control-allow-origin')).toBe('*');
    });

    it('refuses other origins when none is configured', async () => {
      const { handle } = cors();
      const response = await handle(hosted('OPTIONS'));
      expect(response.status).toBe(403);
      const minted = await handle(hosted('POST'));
      expect(minted.headers.get('access-control-allow-origin')).toBeNull();
    });

    it('still checks the list when the caller origin is visible', async () => {
      const { handle } = cors('https://*.on.expo.app');
      const request = new Request(URL, { method: 'OPTIONS', headers: { Origin: 'https://evil.example', 'Sec-Fetch-Site': 'cross-site' } });
      expect((await handle(request)).status).toBe(403);
    });
  });

  it('ignores entries that would allow every origin', () => {
    expect(parseAllowedOrigins('*, https://*, *.example.com, https://ok.example, https://*.dev.example/')).toEqual([
      'https://ok.example',
      'https://*.dev.example',
    ]);
  });

  it('lets an allowed page read the answer, and still requires the app token', async () => {
    const { handle } = cors();
    const ok = await handle(post({ 'X-App-Token': TOKEN, Origin: 'http://localhost:8081' }));
    expect(ok.status).toBe(200);
    expect(ok.headers.get('access-control-allow-origin')).toBe('http://localhost:8081');
    expect((await ok.json()).client_secret.value).toBe('s8k_cs_abc');

    const noToken = await handle(post({ Origin: 'http://localhost:8081' }));
    expect(noToken.status).toBe(401);
  });

  it('adds nothing for other origins or for callers that are not browsers', async () => {
    const { handle } = cors();
    const callers: Record<string, string>[] = [{ 'X-App-Token': TOKEN, Origin: 'https://evil.example' }, { 'X-App-Token': TOKEN }];
    for (const headers of callers) {
      const response = await handle(post(headers));
      expect(response.status).toBe(200);
      expect(response.headers.get('access-control-allow-origin')).toBeNull();
    }
  });
});
