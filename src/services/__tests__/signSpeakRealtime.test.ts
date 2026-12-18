import { SignSpeakError } from '../signSpeak';
import {
  createProxyMinter,
  startRealtimeSession,
  type ClientSecret,
  type PeerLike,
  type RealtimeOptions,
} from '../signSpeakRealtime';
import { chooseCaptureMode } from '../index';

const SECRET: ClientSecret = { value: 's8k_cs_abc', iceServers: [{ urls: 'turn:t.example' }] };
const CALL = 'https://api.sign-speak.com/v1/realtime/calls/call_1';

function fakePeer() {
  const order: string[] = [];
  const sent: { event_id: string; type: string }[] = [];
  let onMessage: (event: { data: unknown }) => void = () => {};
  const listeners: Record<string, () => void> = {};
  const peer = {
    iceGatheringState: 'complete',
    connectionState: 'new',
    localDescription: { sdp: 'v=0 offer' },
    closed: false,
    createDataChannel: (label: string) => {
      order.push(`channel:${label}`);
      return {
        readyState: 'open',
        send: (data: string) => sent.push(JSON.parse(data)),
        close: () => {},
        addEventListener: (_type: string, listener: (event: { data: unknown }) => void) => (onMessage = listener),
      };
    },
    addTransceiver: (kind: string) => order.push(`transceiver:${kind}`),
    addTrack: () => order.push('track:video'),
    createOffer: async () => ({ type: 'offer', sdp: 'v=0 offer' }),
    setLocalDescription: async () => {},
    setRemoteDescription: jest.fn(async () => {}),
    addEventListener: (type: string, listener: () => void) => (listeners[type] = listener),
    close: () => (peer.closed = true),
  };
  return {
    peer,
    order,
    sent,
    listeners,
    emit: (event: object) => onMessage({ data: JSON.stringify(event) }),
  };
}

function setup(options: Partial<RealtimeOptions> = {}) {
  const fake = fakePeer();
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchImpl = jest.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    if (init.method === 'DELETE') return new Response(null, { status: 204 });
    return new Response('v=0 answer', { status: 201, headers: { Location: '/v1/realtime/calls/call_1' } });
  }) as unknown as typeof fetch;
  const configs: unknown[] = [];
  const states: string[] = [];
  const interim: string[] = [];
  const session = startRealtimeSession({
    mint: async () => SECRET,
    stream: { getTracks: () => [], getVideoTracks: () => [{}] },
    rtc: {
      createPeerConnection: (config) => {
        configs.push(config);
        return fake.peer as unknown as PeerLike;
      },
    },
    fetchImpl,
    onState: (state) => states.push(state),
    onInterim: (text) => interim.push(text),
    ...options,
  });
  return { ...fake, calls, configs, states, interim, session };
}

/** Lets the connect steps (all resolved promises) run. */
const settle = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};

describe('realtime session', () => {
  it('connects with the client secret, audio section before video', async () => {
    const t = setup();
    await settle();

    expect(t.configs).toEqual([{ iceServers: SECRET.iceServers }]);
    expect(t.order).toEqual(['channel:sign-speak-events', 'transceiver:audio', 'track:video']);
    expect(t.calls).toHaveLength(1);
    expect(t.calls[0].url).toBe('https://api.sign-speak.com/v1/realtime/calls');
    expect(t.calls[0].init.headers).toEqual({ Authorization: 'Bearer s8k_cs_abc', 'Content-Type': 'application/sdp' });
    expect(t.calls[0].init.body).toBe('v=0 offer');
    expect(t.peer.setRemoteDescription).toHaveBeenCalledWith({ type: 'answer', sdp: 'v=0 answer' });
    t.session.close();
    await expect(t.session.result).rejects.toMatchObject({ code: 'aborted' });
  });

  it('shows interim text, returns the final text, then hangs up', async () => {
    const t = setup();
    await settle();
    t.emit({ type: 'session.created' });
    t.emit({ type: 'session.waiting', queue_position: 2 });
    t.emit({ type: 'session.admitted', session: { status: 'active' } });
    expect(t.sent).toEqual([]); // nothing is recognized until the player starts

    t.session.begin();
    expect(t.sent.map((e) => e.type)).toEqual(['slr.start']);
    t.emit({ type: 'slr.transcript.delta', text: 'B' });
    t.emit({ type: 'slr.transcript.delta', text: 'Bear' });
    t.session.finish();
    expect(t.sent.map((e) => e.type)).toEqual(['slr.start', 'slr.stop']);
    expect(new Set(t.sent.map((e) => e.event_id)).size).toBe(2);
    t.emit({ type: 'slr.transcript.done', text: ' The bear. ', confidence: 0.65 });

    await expect(t.session.result).resolves.toEqual({ text: 'The bear.', confidence: 0.65 });
    expect(t.interim).toEqual(['B', 'Bear']);
    expect(t.states).toEqual(['connecting', 'waiting', 'ready', 'signing', 'finishing']);
    expect(t.peer.closed).toBe(true);
    expect(t.calls[1]).toEqual({ url: CALL, init: { method: 'DELETE', headers: { Authorization: 'Bearer s8k_cs_abc' } } });
  });

  it('starts on admission when asked to', async () => {
    const t = setup({ autoBegin: true });
    await settle();
    t.emit({ type: 'session.admitted' });
    expect(t.sent.map((e) => e.type)).toEqual(['slr.start']);
    t.session.close();
  });

  it('close() hangs up and rejects as aborted', async () => {
    const t = setup();
    await settle();
    t.emit({ type: 'session.admitted' });
    t.session.close();
    t.session.close();
    await expect(t.session.result).rejects.toMatchObject({ code: 'aborted' });
    expect(t.peer.closed).toBe(true);
    expect(t.calls.filter((c) => c.init.method === 'DELETE')).toHaveLength(1);
  });

  it('does not create a call when closed before the secret arrives', async () => {
    const t = setup();
    t.session.close();
    await settle();
    expect(t.calls).toHaveLength(0);
    expect(t.configs).toHaveLength(0);
  });

  describe('timers', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it('closes an admitted session that is never used', async () => {
      const t = setup({ timeouts: { idleMs: 500 } });
      await settle();
      t.emit({ type: 'session.admitted' });
      jest.advanceTimersByTime(500);
      await expect(t.session.result).rejects.toMatchObject({ code: 'idle' });
      expect(t.peer.closed).toBe(true);
      expect(t.calls.some((c) => c.init.method === 'DELETE')).toBe(true);
    });

    it('stops a long answer by itself', async () => {
      const t = setup({ autoBegin: true, timeouts: { maxSigningMs: 1000 } });
      await settle();
      t.emit({ type: 'session.admitted' });
      jest.advanceTimersByTime(1000);
      expect(t.sent.map((e) => e.type)).toEqual(['slr.start', 'slr.stop']);
      t.session.close();
    });

    it('times out when the session is never admitted', async () => {
      const t = setup({ timeouts: { connectMs: 800 } });
      await settle();
      jest.advanceTimersByTime(800);
      await expect(t.session.result).rejects.toMatchObject({ code: 'timeout' });
      expect(t.peer.closed).toBe(true);
    });
  });

  it.each([
    [{ type: 'session.ended', reason: 'quota_exceeded' }, 'quota'],
    [{ type: 'session.ended', reason: 'worker_error' }, 'failed'],
    [{ type: 'error', fatal: true, error: { code: 'worker_error' } }, 'failed'],
    [{ type: 'slr.transcript.done', text: '  ' }, 'no-text'],
  ])('fails on %j', async (event, code) => {
    const t = setup({ autoBegin: true });
    await settle();
    t.emit({ type: 'session.admitted' });
    t.emit(event);
    await expect(t.session.result).rejects.toMatchObject({ code });
    expect(t.peer.closed).toBe(true);
  });

  it('fails when Sign-Speak rejects slr.start, and ignores unrelated non-fatal errors', async () => {
    const t = setup({ autoBegin: true });
    await settle();
    t.emit({ type: 'session.admitted' });
    t.emit({ type: 'error', client_event_id: null, error: { code: 'something_minor' } });
    expect(t.peer.closed).toBe(false);
    t.emit({ type: 'error', client_event_id: t.sent[0].event_id, error: { code: 'not_admitted' } });
    await expect(t.session.result).rejects.toBeInstanceOf(SignSpeakError);
  });

  it('reports a refused call', async () => {
    const fetchImpl = (async () => Response.json({ error: { code: 'invalid_client_secret' } }, { status: 401 })) as unknown as typeof fetch;
    const t = setup({ fetchImpl });
    await expect(t.session.result).rejects.toMatchObject({ code: 'unauthorized' });
  });
});

describe('proxy minter', () => {
  it('sends the app token to the proxy only, and no body', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const fetchImpl = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return Response.json({ client_secret: { value: 's8k_cs_x', expires_at: 5 }, ice_servers: [] });
    }) as unknown as typeof fetch;
    const secret = await createProxyMinter('https://app.example/api/signspeak/', 'tok', fetchImpl)();
    expect(secret).toEqual({ value: 's8k_cs_x', expiresAt: 5, iceServers: [] });
    expect(calls).toEqual([
      { url: 'https://app.example/api/signspeak/realtime/client_secrets', init: { method: 'POST', headers: { 'X-App-Token': 'tok' } } },
    ]);
  });

  it('maps a rate limit from the proxy', async () => {
    const fetchImpl = (async () => Response.json({ error: { code: 'rate_limited' } }, { status: 429 })) as unknown as typeof fetch;
    await expect(createProxyMinter('https://p', 'tok', fetchImpl)()).rejects.toMatchObject({ code: 'rate-limited' });
  });
});

describe('chooseCaptureMode', () => {
  const on = { forceClipUpload: false, webrtcAvailable: true };
  it('uses realtime by default for the proxy and the dev direct key', () => {
    expect(chooseCaptureMode({ mode: 'proxy', ...on })).toBe('realtime');
    expect(chooseCaptureMode({ mode: 'direct', ...on })).toBe('realtime');
  });
  it('falls back to clip upload for the flag, no WebRTC, the mock and no configuration', () => {
    expect(chooseCaptureMode({ mode: 'proxy', forceClipUpload: true, webrtcAvailable: true })).toBe('clip');
    expect(chooseCaptureMode({ mode: 'proxy', forceClipUpload: false, webrtcAvailable: false })).toBe('clip');
    expect(chooseCaptureMode({ mode: 'mock', ...on })).toBe('clip');
    expect(chooseCaptureMode({ mode: 'unconfigured', ...on })).toBe('clip');
  });
});
