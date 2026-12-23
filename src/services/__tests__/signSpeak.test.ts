import {
  SignSpeakError,
  createProxySignSpeakClient,
  createSignSpeakClient,
  describeSignSpeakError,
  isLowConfidence,
} from '../signSpeak';
import { chooseSignSpeakMode, getSignSpeakService } from '../index';
import { createMockSignSpeak } from '../signSpeakMock';

type Reply = { status: number; body: unknown } | Error;

/** A fetch stand-in that replays scripted replies and records calls. */
function scriptedFetch(replies: Reply[]) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchImpl = jest.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const reply = replies.shift();
    if (!reply) throw new Error('No scripted reply left');
    if (reply instanceof Error) throw reply;
    return { ok: reply.status >= 200 && reply.status < 300, status: reply.status, json: async () => reply.body } as Response;
  }) as unknown as typeof fetch;
  return { fetchImpl, calls };
}

const base = { readBase64: async () => 'QUJD', sleep: async () => {}, pollIntervalMs: 1 };
const job = (status: string, extra: object = {}) => ({ status: 202, body: { id: 'slrtx_1', object: 'sign.translation', model: 'm', status, created_at: 0, ...extra } });

describe('Sign-Speak client', () => {
  it('creates a translation, polls it, and returns text and confidence', async () => {
    const { fetchImpl, calls } = scriptedFetch([
      job('queued'),
      job('in_progress'),
      job('completed', { text: ' Banana ', confidence: 0.83 }),
    ]);
    const client = createSignSpeakClient({ ...base, apiKey: 's8k_sk_test', fetchImpl });

    const result = await client.recognize({ uri: 'file:///clip.mov' }, { hint: 'Fruit' });

    expect(result).toEqual({ text: 'Banana', confidence: 0.83 });
    expect(calls[0].url).toBe('https://api.sign-speak.com/v1/sign/translations');
    expect(calls[0].init.method).toBe('POST');
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe('Bearer s8k_sk_test');
    expect(JSON.parse(calls[0].init.body as string)).toEqual({
      model: 'iris.5.glance',
      input: { data: 'QUJD', mime_type: 'video/quicktime' },
      hint: 'Fruit',
    });
    expect(calls[1].url).toBe('https://api.sign-speak.com/v1/sign/translations/slrtx_1');
    expect(calls[1].init.method).toBe('GET');
  });

  it('reports status as the request moves along', async () => {
    const { fetchImpl } = scriptedFetch([job('queued'), job('in_progress'), job('completed', { text: 'Bear' })]);
    const seen: string[] = [];
    await createSignSpeakClient({ ...base, apiKey: 'k', fetchImpl }).recognize({ uri: 'a.mp4' }, { onStatus: (s) => seen.push(s) });
    expect(seen).toEqual(['preparing', 'sending', 'queued', 'recognizing', 'received']);
  });

  it('leaves confidence undefined when the API returns null', async () => {
    const { fetchImpl } = scriptedFetch([job('completed', { text: 'Bear', confidence: null })]);
    const result = await createSignSpeakClient({ ...base, apiKey: 'k', fetchImpl }).recognize({ uri: 'a.mp4' });
    expect(result).toEqual({ text: 'Bear', confidence: undefined });
  });

  it('fails without a key before making any request', async () => {
    const { fetchImpl, calls } = scriptedFetch([]);
    await expect(createSignSpeakClient({ ...base, fetchImpl }).recognize({ uri: 'a.mp4' })).rejects.toMatchObject({ code: 'missing-key' });
    expect(calls).toHaveLength(0);
  });

  it.each([
    [401, 'invalid_api_key', 'unauthorized'],
    [402, 'insufficient_credits', 'quota'],
    [429, 'quota_exceeded', 'quota'],
    [429, 'rate_limited', 'rate-limited'],
    [413, 'payload_too_large', 'too-large'],
    [422, 'unsupported_media', 'unsupported-media'],
    [500, 'internal_error', 'server'],
  ])('maps HTTP %i %s to "%s"', async (status, code, expected) => {
    const { fetchImpl } = scriptedFetch([{ status, body: { error: { type: 't', code, message: 'm' }, request_id: 'req_1' } }]);
    await expect(createSignSpeakClient({ ...base, apiKey: 'k', fetchImpl }).recognize({ uri: 'a.mp4' })).rejects.toMatchObject({
      code: expected,
      status,
      requestId: 'req_1',
    });
  });

  it('reports network failures', async () => {
    const { fetchImpl } = scriptedFetch([new TypeError('Network request failed')]);
    await expect(createSignSpeakClient({ ...base, apiKey: 'k', fetchImpl }).recognize({ uri: 'a.mp4' })).rejects.toMatchObject({ code: 'network' });
  });

  it('retries a failed poll, then succeeds', async () => {
    const { fetchImpl, calls } = scriptedFetch([
      job('queued'),
      { status: 503, body: { error: { code: 'overloaded' } } },
      job('completed', { text: 'Boat', confidence: 0.9 }),
    ]);
    const result = await createSignSpeakClient({ ...base, apiKey: 'k', fetchImpl }).recognize({ uri: 'a.mp4' });
    expect(result.text).toBe('Boat');
    expect(calls).toHaveLength(3);
  });

  it('reports failed jobs and empty results', async () => {
    const failed = scriptedFetch([job('failed', { error: { code: 'unsupported_media' } })]);
    await expect(createSignSpeakClient({ ...base, apiKey: 'k', fetchImpl: failed.fetchImpl }).recognize({ uri: 'a.mp4' })).rejects.toMatchObject({ code: 'unsupported-media' });
    const empty = scriptedFetch([job('completed', { text: '  ' })]);
    await expect(createSignSpeakClient({ ...base, apiKey: 'k', fetchImpl: empty.fetchImpl }).recognize({ uri: 'a.mp4' })).rejects.toMatchObject({ code: 'no-text' });
  });

  it('times out, and asks Sign-Speak to cancel the job', async () => {
    const calls: string[] = [];
    const fetchImpl = (async (url: string, init: RequestInit) => {
      calls.push(`${init.method} ${url}`);
      if (init.method === 'POST' && !url.endsWith('/cancel')) return { ok: true, status: 202, json: async () => job('queued').body } as Response;
      if (url.endsWith('/cancel')) return { ok: true, status: 200, json: async () => ({}) } as Response;
      return new Promise<Response>((_, reject) => init.signal?.addEventListener('abort', () => reject(new Error('Aborted'))));
    }) as unknown as typeof fetch;
    const client = createSignSpeakClient({ ...base, apiKey: 'k', fetchImpl, timeoutMs: 30 });
    await expect(client.recognize({ uri: 'a.mp4' })).rejects.toMatchObject({ code: 'timeout' });
    expect(calls[calls.length - 1]).toBe('POST https://api.sign-speak.com/v1/sign/translations/slrtx_1/cancel');
  });

  it('stops when the caller aborts', async () => {
    const controller = new AbortController();
    const fetchImpl = (async (_url: string, init: RequestInit) =>
      new Promise<Response>((_, reject) => init.signal?.addEventListener('abort', () => reject(new Error('Aborted'))))) as unknown as typeof fetch;
    const pending = createSignSpeakClient({ ...base, apiKey: 'k', fetchImpl }).recognize({ uri: 'a.mp4' }, { signal: controller.signal });
    setTimeout(() => controller.abort(), 5);
    await expect(pending).rejects.toMatchObject({ code: 'aborted' });
  });

  it('sends no key through the proxy', async () => {
    const { fetchImpl, calls } = scriptedFetch([job('completed', { text: 'Bus' })]);
    const client = createProxySignSpeakClient('https://proxy.example/api/', { ...base, fetchImpl, appToken: 'tok' });
    expect(client.kind).toBe('proxy');
    await client.recognize({ uri: 'a.mp4' });
    expect(calls[0].url).toBe('https://proxy.example/api/sign/translations');
    const headers = calls[0].init.headers as Record<string, string>;
    expect(headers.Authorization).toBeUndefined();
    expect(headers['X-App-Token']).toBe('tok');
  });

  it('does not send the app token on direct calls to Sign-Speak', async () => {
    const { fetchImpl, calls } = scriptedFetch([job('completed', { text: 'Bus' })]);
    await createSignSpeakClient({ ...base, apiKey: 'k', appToken: 'tok', fetchImpl }).recognize({ uri: 'a.mp4' });
    expect((calls[0].init.headers as Record<string, string>)['X-App-Token']).toBeUndefined();
  });
});

describe('helpers', () => {
  it('flags low confidence only when a score is present', () => {
    expect(isLowConfidence({ text: 'a', confidence: 0.3 })).toBe(true);
    expect(isLowConfidence({ text: 'a', confidence: 0.9 })).toBe(false);
    expect(isLowConfidence({ text: 'a' })).toBe(false);
  });

  it('describes errors in plain language', () => {
    expect(describeSignSpeakError(new SignSpeakError('network', 'x'))).toMatch(/connection/i);
    expect(describeSignSpeakError(new Error('boom'))).toMatch(/problem/i);
  });
});

describe('mock service', () => {
  it('returns scripted text with a confidence, and a low one every 4th call', async () => {
    const mock = createMockSignSpeak({ nextText: () => 'bear', delayMs: 0 });
    const results = [];
    for (let i = 0; i < 4; i++) results.push(await mock.recognize({ uri: 'x' }));
    expect(results[0]).toEqual({ text: 'bear', confidence: 0.92 });
    expect(isLowConfidence(results[3])).toBe(true);
  });

  it('can fail and can be aborted', async () => {
    await expect(createMockSignSpeak({ failWith: 'network', delayMs: 0 }).recognize({ uri: 'x' })).rejects.toMatchObject({ code: 'network' });
    const controller = new AbortController();
    const pending = createMockSignSpeak({ delayMs: 1000 }).recognize({ uri: 'x' }, { signal: controller.signal });
    controller.abort();
    await expect(pending).rejects.toMatchObject({ code: 'aborted' });
  });
});

describe('choosing how to reach Sign-Speak', () => {
  const proxyUrl = 'https://example.expo.app/api/signspeak';

  it('uses the proxy whenever one is configured', () => {
    expect(chooseSignSpeakMode({ proxyUrl, apiKey: 'k', isDev: true, useMock: false })).toBe('proxy');
    expect(chooseSignSpeakMode({ proxyUrl, isDev: false, useMock: false })).toBe('proxy');
  });

  it('allows the direct key in development only', () => {
    expect(chooseSignSpeakMode({ apiKey: 'k', isDev: true, useMock: false })).toBe('direct');
    expect(chooseSignSpeakMode({ apiKey: 'k', isDev: false, useMock: false })).toBe('unconfigured');
  });

  it('falls back to the mock in development and to an error in production', () => {
    expect(chooseSignSpeakMode({ isDev: true, useMock: false })).toBe('mock');
    expect(chooseSignSpeakMode({ isDev: false, useMock: false })).toBe('unconfigured');
  });

  it('honours the mock setting first', () => {
    expect(chooseSignSpeakMode({ proxyUrl, apiKey: 'k', isDev: false, useMock: true })).toBe('mock');
  });

  it('describes the configuration error for players', () => {
    expect(describeSignSpeakError(new SignSpeakError('not-configured', 'x'))).toMatch(/configuration error/i);
    expect(getSignSpeakService({ useMock: true }).kind).toBe('mock');
  });
});
