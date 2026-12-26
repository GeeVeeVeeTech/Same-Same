import { SignSpeakError, logSignSpeakError, type RecognitionResult } from '../signSpeak';
import {
  createProxyMinter,
  createRealtimeEventLogger,
  startRealtimeSession,
  type ClientSecret,
  type PeerLike,
  type RealtimeOptions,
} from '../signSpeakRealtime';
import { chooseCaptureMode, explainCaptureMode } from '../index';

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
  const texts: string[] = [];
  const results: RecognitionResult[] = [];
  const ends: SignSpeakError[] = [];
  const raw: [string, unknown][] = [];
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
    autoBegin: true,
    onState: (state) => states.push(state),
    onTranscript: (view) => texts.push(view.text),
    onAttemptDone: (result) => results.push(result),
    onEnd: (error) => ends.push(error),
    onRawEvent: (direction, event) => raw.push([direction, event]),
    ...options,
  });
  const types = () => fake.sent.map((e) => e.type);
  const deletes = () => calls.filter((c) => c.init.method === 'DELETE');
  return { ...fake, calls, configs, states, texts, results, ends, raw, session, types, deletes };
}

/** Lets the connect steps (all resolved promises) run. */
const settle = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};

const delta = (item_id: string, text: string) => ({ type: 'slr.transcript.delta', item_id, text });
const done = (item_id: string, text: string, confidence = 0.65) => ({ type: 'slr.transcript.done', item_id, text, confidence });

describe('realtime session', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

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
  });

  it('calls nothing back before it returns, so callbacks can use the session object', async () => {
    // On web a callback that ran inside startRealtimeSession would read the caller's
    // `const session` before it is set, which throws. (Hermes does not throw, so this
    // only failed in browsers.)
    let called = 0;
    const count = () => void (called += 1);
    const t = setup({ onState: count, onTranscript: count, onAttemptDone: count, onEnd: count, onRawEvent: count });
    expect(called).toBe(0);
    await settle();
    expect(t.calls).toHaveLength(1); // and it went on to connect
    t.session.close();
  });

  it('keeps the underlying error when something unexpected fails', async () => {
    const boom = new TypeError('createPeerConnection is not a function');
    const t = setup({ rtc: { createPeerConnection: () => { throw boom; } } });
    await settle();
    expect(t.ends).toHaveLength(1);
    expect(t.ends[0].code).toBe('failed');
    expect(t.ends[0].message).toContain('createPeerConnection is not a function');
    expect(t.ends[0].cause).toBe(boom);
  });

  it('starts recognizing on admission, with no button press', async () => {
    const t = setup();
    await settle();
    t.emit({ type: 'session.created' });
    t.emit({ type: 'session.waiting', queue_position: 2 });
    expect(t.types()).toEqual([]);
    t.emit({ type: 'session.admitted', session: { status: 'active' } });
    expect(t.types()).toEqual(['slr.start']);
    expect(t.states).toEqual(['waiting', 'signing']);
    t.session.close();
  });

  it('finishes by itself once the transcript stops changing, and keeps the session open', async () => {
    const t = setup();
    await settle();
    t.emit({ type: 'session.admitted' });
    t.emit(delta('item_1', 'Polar'));
    jest.advanceTimersByTime(1000);
    t.emit(delta('item_1', 'Polar bear')); // new text: the quiet period starts again
    jest.advanceTimersByTime(1000);
    t.emit(delta('item_1', 'Polar bear')); // the same text again does not
    expect(t.types()).toEqual(['slr.start']);
    jest.advanceTimersByTime(500);
    expect(t.types()).toEqual(['slr.start', 'slr.stop']);
    expect(new Set(t.sent.map((e) => e.event_id)).size).toBe(2);

    t.emit(done('item_1', 'Polar bear.'));
    expect(t.results).toEqual([{ text: 'Polar bear.', confidence: 0.65 }]);
    expect(t.texts).toEqual(['', 'Polar', 'Polar bear', 'Polar bear', 'Polar bear.']);
    expect(t.states).toEqual(['signing', 'finishing', 'ready']);
    expect(t.peer.closed).toBe(false);
    expect(t.ends).toEqual([]);

    t.session.close();
    expect(t.peer.closed).toBe(true);
    expect(t.deletes()).toEqual([{ url: CALL, init: { method: 'DELETE', headers: { Authorization: 'Bearer s8k_cs_abc' } } }]);
  });

  it('does not finish while nothing has been recognized, until the cap', async () => {
    const t = setup();
    await settle();
    t.emit({ type: 'session.admitted' });
    jest.advanceTimersByTime(9_999);
    expect(t.types()).toEqual(['slr.start']);
    jest.advanceTimersByTime(1);
    expect(t.types()).toEqual(['slr.start', 'slr.stop']);
    t.emit(done('item_1', ''));
    expect(t.results).toEqual([{ text: '', confidence: 0.65 }]);
    t.session.close();
  });

  it('finish() submits now', async () => {
    const t = setup();
    await settle();
    t.emit({ type: 'session.admitted' });
    t.emit(delta('item_1', 'Bear'));
    t.session.finish();
    t.session.finish();
    expect(t.types()).toEqual(['slr.start', 'slr.stop']);
    t.emit(done('item_1', 'Bear'));
    expect(t.results.map((r) => r.text)).toEqual(['Bear']);
    t.session.close();
  });

  it('builds the answer from every utterance of the attempt, not only the last', async () => {
    const t = setup();
    await settle();
    t.emit({ type: 'session.admitted' });
    t.emit(delta('item_1', 'Polar'));
    t.emit(done('item_1', 'Polar'));
    t.emit(delta('item_2', 'bear'));
    t.session.finish();
    t.emit(done('item_2', 'bear'));
    expect(t.results.map((r) => r.text)).toEqual(['Polar bear']);
    t.session.close();
  });

  it('never scores interim text: with no done event the attempt ends empty', async () => {
    const t = setup({ timeouts: { finishMs: 2_000 } });
    await settle();
    t.emit({ type: 'session.admitted' });
    t.emit(delta('item_1', 'Bear'));
    t.session.finish();
    jest.advanceTimersByTime(2_000);
    expect(t.results).toEqual([{ text: '', confidence: undefined }]);
    t.session.close();
  });

  describe('redo', () => {
    it('starts a fresh attempt on the same session and ignores the old one', async () => {
      const t = setup();
      await settle();
      t.emit({ type: 'session.admitted' });
      t.emit(delta('item_1', 'Wrong'));

      t.session.begin();
      expect(t.types()).toEqual(['slr.start', 'slr.stop', 'slr.start']);
      expect(t.texts.at(-1)).toBe('');
      expect(t.peer.closed).toBe(false);
      expect(t.calls).toHaveLength(1); // no new secret, no new call

      t.emit(delta('item_2', 'Bear'));
      t.emit(done('item_1', 'Wrong word')); // the discarded utterance finishing late
      expect(t.results).toEqual([]);
      expect(t.texts.at(-1)).toBe('Bear');

      t.session.finish();
      t.emit(done('item_2', 'Bear'));
      expect(t.results.map((r) => r.text)).toEqual(['Bear']);
      t.session.close();
    });

    it('ignores the old result when the old attempt had recognized nothing yet', async () => {
      const t = setup();
      await settle();
      t.emit({ type: 'session.admitted' });
      t.session.begin();
      t.emit(done('item_1', '')); // belongs to the discarded attempt
      expect(t.results).toEqual([]);
      t.emit(delta('item_2', 'Bear'));
      t.session.finish();
      t.emit(done('item_2', 'Bear'));
      expect(t.results.map((r) => r.text)).toEqual(['Bear']);
      t.session.close();
    });

    it('works after an attempt has ended, and while waiting for a final text', async () => {
      const t = setup();
      await settle();
      t.emit({ type: 'session.admitted' });
      t.emit(delta('item_1', 'It is very big'));
      t.session.finish();
      t.emit(done('item_1', 'It is very big'));
      t.session.begin(); // after the attempt ended: nothing to stop
      expect(t.types()).toEqual(['slr.start', 'slr.stop', 'slr.start']);

      t.emit(delta('item_2', 'Bea'));
      t.session.finish();
      t.session.begin(); // while finishing: slr.stop was already sent
      expect(t.types()).toEqual(['slr.start', 'slr.stop', 'slr.start', 'slr.stop', 'slr.start']);
      t.emit(done('item_2', 'Bea'));
      expect(t.results.map((r) => r.text)).toEqual(['It is very big']);
      t.session.close();
    });
  });

  it('close() hangs up once and fires no callbacks', async () => {
    const t = setup();
    await settle();
    t.emit({ type: 'session.admitted' });
    t.emit(delta('item_1', 'Bear'));
    t.session.close();
    t.session.close();
    t.emit(done('item_1', 'Bear'));
    jest.advanceTimersByTime(60_000);
    expect(t.peer.closed).toBe(true);
    expect(t.deletes()).toHaveLength(1);
    expect(t.results).toEqual([]);
    expect(t.ends).toEqual([]);
    expect(t.types()).toEqual(['slr.start']);
  });

  it('does not create a call when closed before the secret arrives', async () => {
    const t = setup();
    t.session.close();
    await settle();
    expect(t.calls).toHaveLength(0);
    expect(t.configs).toHaveLength(0);
  });

  it('closes a session left with nothing being signed', async () => {
    const t = setup({ timeouts: { idleMs: 500 } });
    await settle();
    t.emit({ type: 'session.admitted' });
    t.emit(delta('item_1', 'It is very big'));
    t.session.finish();
    t.emit(done('item_1', 'It is very big'));
    jest.advanceTimersByTime(500);
    expect(t.ends.map((e) => e.code)).toEqual(['idle']);
    expect(t.peer.closed).toBe(true);
    expect(t.deletes()).toHaveLength(1);
  });

  it('times out when the session is never admitted', async () => {
    const t = setup({ timeouts: { connectMs: 800 } });
    await settle();
    jest.advanceTimersByTime(800);
    expect(t.ends.map((e) => e.code)).toEqual(['timeout']);
    expect(t.peer.closed).toBe(true);
  });

  it.each([
    [{ type: 'session.ended', reason: 'quota_exceeded' }, 'quota'],
    [{ type: 'session.ended', reason: 'worker_error' }, 'failed'],
    [{ type: 'error', fatal: true, error: { code: 'internal_error' } }, 'failed'],
    [{ type: 'error', fatal: true, error: { code: 'insufficient_credits' } }, 'quota'],
  ])('ends on %j', async (event, code) => {
    const t = setup();
    await settle();
    t.emit({ type: 'session.admitted' });
    t.emit(event);
    expect(t.ends.map((e) => e.code)).toEqual([code]);
    expect(t.peer.closed).toBe(true);
  });

  it('ends when Sign-Speak rejects slr.start, and ignores unrelated non-fatal errors', async () => {
    const t = setup();
    await settle();
    t.emit({ type: 'session.admitted' });
    t.emit({ type: 'error', client_event_id: null, error: { code: 'invalid_event' } });
    expect(t.peer.closed).toBe(false);
    t.emit({ type: 'error', client_event_id: t.sent[0].event_id, error: { code: 'session_waiting' } });
    expect(t.ends.map((e) => e.code)).toEqual(['failed']);
  });

  it('reports a refused call', async () => {
    const fetchImpl = (async () => Response.json({ error: { code: 'invalid_api_key' } }, { status: 401 })) as unknown as typeof fetch;
    const t = setup({ fetchImpl });
    await settle();
    expect(t.ends.map((e) => e.code)).toEqual(['unauthorized']);
  });

  it('hands every raw event to the logger, received and sent, untouched', async () => {
    const t = setup();
    await settle();
    const admitted = { type: 'session.admitted', event_id: 'evt_1', session: { id: 'call_1' } };
    t.emit(admitted);
    t.emit({ type: 'usage.update', usage: { input_seconds: 3.333 } });
    expect(t.raw).toEqual([
      ['in', admitted],
      ['out', t.sent[0]],
      ['in', { type: 'usage.update', usage: { input_seconds: 3.333 } }],
    ]);
    t.session.close();
  });
});

describe('realtime event logger', () => {
  it('prints one line per event with both timestamps and the payload', () => {
    const lines: string[] = [];
    const log = createRealtimeEventLogger((line) => lines.push(line));
    log('in', { type: 'slr.transcript.delta', item_id: 'item_1', text: 'Bear' });
    log('out', { event_id: 'evt_1', type: 'slr.stop' });
    expect(lines[0]).toMatch(/^\[sign-speak rt\] \+ +\d+ms \d{4}-\d\d-\d\dT[\d:.]+Z <- \{"type":"slr.transcript.delta","item_id":"item_1","text":"Bear"\}$/);
    expect(lines[1]).toMatch(/-> \{"event_id":"evt_1","type":"slr.stop"\}$/);
  });
});

describe('error log', () => {
  it('prints name, message and stack of the error and of its cause', () => {
    const cause = new TypeError('Failed to fetch');
    const error = new SignSpeakError('network', 'Could not reach https://p/x', { cause });
    const printed: string[] = [];
    const summary = logSignSpeakError('the realtime session', error, (line) => printed.push(String(line)));
    expect(summary).toBe('SignSpeakError [network]: Could not reach https://p/x (caused by TypeError: Failed to fetch)');
    expect(printed[0]).toBe('[sign-speak] error in the realtime session: SignSpeakError [network]: Could not reach https://p/x');
    expect(printed.join('\n')).toContain('caused by: TypeError: Failed to fetch');
    expect(printed.some((line) => line.includes('    at '))).toBe(true);
  });

  it('copes with things that are not errors', () => {
    expect(logSignSpeakError('x', 'just a string', () => {})).toBe('string: just a string');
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
  it('says why a path was chosen', () => {
    expect(explainCaptureMode({ mode: 'proxy', ...on })).toEqual({ capture: 'realtime', reason: 'client secrets come from the proxy' });
    expect(explainCaptureMode({ mode: 'mock', ...on }).reason).toMatch(/mock service/);
    expect(explainCaptureMode({ mode: 'proxy', forceClipUpload: true, webrtcAvailable: true }).reason).toMatch(/CLIP_UPLOAD=1/);
    expect(explainCaptureMode({ mode: 'proxy', forceClipUpload: false, webrtcAvailable: false }).reason).toMatch(/WebRTC is not available/);
  });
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
