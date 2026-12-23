/**
 * Sign-Speak realtime recognition: live ASL video -> interim text -> final text.
 *
 * Written against https://docs.sign-speak.com/guides/realtime, read 2026-12-18:
 *
 *   1. Get a client secret. In production our server mints it
 *      (POST {proxy}/realtime/client_secrets, see src/server/signSpeakRealtimeMint.ts).
 *   2. WebRTC. Create a data channel "sign-speak-events", add an audio section
 *      first and the camera video second (the server reads them in that order),
 *      then POST the SDP offer:
 *        POST https://api.sign-speak.com/v1/realtime/calls
 *        Authorization: Bearer <client secret>, Content-Type: application/sdp
 *        -> 201, SDP answer in the body, call URL in the Location header.
 *      DELETE the call URL (same bearer) to hang up.
 *   3. JSON events on the data channel.
 *        server: session.waiting { queue_position }, session.admitted,
 *                slr.transcript.delta { item_id, text, segments? }  (text is the full text so far),
 *                slr.transcript.done { item_id, text, segments?, confidence },
 *                error (a fatal one ends the session), session.ended { reason }
 *        client: { type: "slr.start" } and { type: "slr.stop" }, each with a
 *                session-unique event_id. slr.stop ends the utterance and
 *                produces slr.transcript.done.
 *
 * Only the client secret goes to Sign-Speak from the app. The secret key stays
 * on the server and the app token goes to our server only.
 *
 * One session covers one answer. Within it there can be several attempts (the
 * player presses Redo): each is one slr.start ... slr.stop utterance, and its
 * transcript is built by ./realtimeTranscript.ts from every event of the attempt.
 *
 * Billing: recognition is billed in seconds of video per recognized utterance.
 * The docs do not say what an open, idle session costs, so the session is closed
 * as soon as it is no longer needed (see close() and the idle timeout).
 *
 * Not documented, so chosen here:
 *   - the exact envelope of `error` events (read defensively below),
 *   - whether an utterance can be discarded without a result. There is no cancel
 *     event, so Redo sends slr.stop and ignores that utterance's events,
 *   - whether the Location header is readable from a browser. If it is not, the
 *     call is ended by closing the peer connection alone, which the docs allow.
 *
 * WebRTC itself is injected (RealtimeDeps), so this file has no platform code:
 * see ./webrtc.ts (web) and ./webrtc.native.ts (react-native-webrtc).
 */
import { SignSpeakError, errorFromResponse, type RecognitionResult } from './signSpeak';
import { realtimeClientSecretRequest, type RealtimeModels } from './realtimeSessionConfig';
import { EMPTY_TRANSCRIPT, RealtimeTranscript, type TranscriptEvent, type TranscriptView } from './realtimeTranscript';

export const SIGN_SPEAK_REALTIME_CALLS_URL = 'https://api.sign-speak.com/v1/realtime/calls';
export const SIGN_SPEAK_EVENTS_CHANNEL = 'sign-speak-events';

export interface IceServer {
  urls: string | string[];
  username?: string;
  credential?: string;
}

export interface ClientSecret {
  value: string;
  /** As Sign-Speak returns it (the docs do not state the unit). */
  expiresAt?: number;
  iceServers: IceServer[];
}

export type MintClientSecret = () => Promise<ClientSecret>;

interface MintBody {
  client_secret?: { value?: unknown; expires_at?: unknown };
  ice_servers?: unknown;
  error?: { code?: string };
  request_id?: string;
}

async function mint(fetchImpl: typeof fetch, url: string, init: RequestInit): Promise<ClientSecret> {
  let response: Response;
  try {
    response = await fetchImpl(url, init);
  } catch (cause) {
    throw new SignSpeakError('network', `Could not reach ${url}: ${String((cause as Error)?.message ?? cause)}`, { cause });
  }
  let body: MintBody | null = null;
  try {
    body = (await response.json()) as MintBody;
  } catch {
    // Handled below.
  }
  if (!response.ok) throw errorFromResponse(response.status, body);
  const value = body?.client_secret?.value;
  if (typeof value !== 'string' || !value) {
    throw new SignSpeakError('bad-response', 'No client secret in the response.', { status: response.status });
  }
  const expiresAt = body?.client_secret?.expires_at;
  return {
    value,
    expiresAt: typeof expiresAt === 'number' ? expiresAt : undefined,
    iceServers: Array.isArray(body?.ice_servers) ? (body.ice_servers as IceServer[]) : [],
  };
}

/** Production path: our server mints the secret. `proxyUrl` ends in /api/signspeak. */
export function createProxyMinter(proxyUrl: string, appToken?: string, fetchImpl?: typeof fetch): MintClientSecret {
  const url = `${proxyUrl.replace(/\/+$/, '')}/realtime/client_secrets`;
  return () =>
    mint(fetchImpl ?? fetch, url, {
      method: 'POST',
      headers: appToken ? { 'X-App-Token': appToken } : {},
    });
}

/**
 * Development only: mints with the secret key from the app itself. The caller
 * (src/services/index.ts) only reaches this in a __DEV__ build.
 */
export function createDirectMinter(apiKey: string, models: RealtimeModels = {}, fetchImpl?: typeof fetch): MintClientSecret {
  return () =>
    mint(fetchImpl ?? fetch, 'https://api.sign-speak.com/v1/realtime/client_secrets', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(realtimeClientSecretRequest(models)),
    });
}

// ---- The small part of WebRTC this file needs. Browser and react-native-webrtc objects both fit. ----

export interface StreamLike {
  getTracks(): { stop(): void }[];
  getVideoTracks(): unknown[];
}

interface ChannelLike {
  readyState: string;
  send(data: string): void;
  close(): void;
  addEventListener(type: 'message', listener: (event: { data: unknown }) => void): void;
}

export interface PeerLike {
  iceGatheringState: string;
  connectionState: string;
  localDescription: { sdp: string } | null;
  createDataChannel(label: string): ChannelLike;
  addTransceiver(kind: 'audio', init: { direction: 'sendrecv' }): unknown;
  addTrack(track: never, stream: never): unknown;
  createOffer(): Promise<{ type: string; sdp?: string }>;
  setLocalDescription(description: never): Promise<void>;
  setRemoteDescription(description: { type: 'answer'; sdp: string }): Promise<void>;
  addEventListener(type: 'icegatheringstatechange' | 'connectionstatechange', listener: () => void): void;
  close(): void;
}

export interface RealtimeDeps {
  createPeerConnection(config: { iceServers: IceServer[] }): PeerLike;
}

/**
 *   connecting  minting the secret and setting up the call
 *   waiting     in Sign-Speak's waiting room (all session slots are in use)
 *   ready       admitted; nothing is being recognized
 *   signing     recognizing; interim text arrives
 *   finishing   slr.stop sent; waiting for the final text
 */
export type RealtimeState = 'connecting' | 'waiting' | 'ready' | 'signing' | 'finishing';

export interface RealtimeTimeouts {
  /** From start until the session is admitted. */
  connectMs: number;
  /** Longest wait for ICE candidates before the offer is sent. */
  iceGatherMs: number;
  /** Admitted with nothing being recognized: close, so an idle session does not stay open. */
  idleMs: number;
  /** Longest single attempt. It is finished automatically after this. */
  maxSigningMs: number;
  /** The transcript has text and has not changed for this long: finish the attempt. */
  quietMs: number;
  /** From slr.stop until the final text. After this the attempt ends with the text received so far. */
  finishMs: number;
}

export const DEFAULT_REALTIME_TIMEOUTS: RealtimeTimeouts = {
  connectMs: 30_000,
  iceGatherMs: 3_000,
  idleMs: 20_000,
  maxSigningMs: 10_000,
  quietMs: 1_500,
  finishMs: 15_000,
};

export interface RealtimeOptions {
  mint: MintClientSecret;
  /** Camera stream. This module never stops it; the caller owns the camera. */
  stream: StreamLike;
  rtc: RealtimeDeps;
  /** Start the first attempt as soon as the session is admitted, without waiting for begin(). */
  autoBegin?: boolean;
  /** State changes after 'connecting', which is where every session starts. */
  onState?: (state: RealtimeState, detail?: { queuePosition?: number | null }) => void;
  /** The transcript of the current attempt, after every event that changes it. */
  onTranscript?: (view: TranscriptView) => void;
  /**
   * An attempt ended. `text` is the final text (from slr.transcript.done events only,
   * never from deltas) and is empty when none arrived. The session stays open.
   */
  onAttemptDone?: (result: RecognitionResult) => void;
  /**
   * The session ended by itself (not through close()): 'idle' when nothing was
   * being recognized, otherwise what went wrong. It is closed by then.
   */
  onEnd?: (error: SignSpeakError) => void;
  /** Every event exactly as received ('in') or sent ('out'). For diagnosis. */
  onRawEvent?: (direction: 'in' | 'out', event: unknown) => void;
  timeouts?: Partial<RealtimeTimeouts>;
  fetchImpl?: typeof fetch;
}

export interface RealtimeSession {
  /**
   * Start a fresh attempt. If one is running it is discarded: its transcript is
   * dropped and its events are ignored. Before admission, it starts on admission.
   */
  begin(): void;
  /** End the current attempt now. onAttemptDone follows with the final text. */
  finish(): void;
  /** Hang up now. Safe to call more than once. No callback fires afterwards. */
  close(): void;
}

/**
 * A logger for onRawEvent: one line per event with the time since the session
 * started, the wall-clock time, the direction and the untouched payload.
 */
export function createRealtimeEventLogger(print: (line: string) => void = console.log) {
  const started = Date.now();
  return (direction: 'in' | 'out', event: unknown) => {
    const now = Date.now();
    print(`[sign-speak rt] +${String(now - started).padStart(5, ' ')}ms ${new Date(now).toISOString()} ${direction === 'in' ? '<-' : '->'} ${JSON.stringify(event)}`);
  };
}

interface ServerEvent extends TranscriptEvent {
  type?: string;
  client_event_id?: string | null;
  reason?: string;
  queue_position?: number | null;
  fatal?: boolean;
  code?: string;
  error?: { code?: string; fatal?: boolean };
}

/** One slr.start ... slr.stop utterance and what was recognized in it. */
interface Attempt {
  transcript: RealtimeTranscript;
  /** item_ids seen for this attempt. */
  itemIds: Set<string>;
  /** The transcript text when the quiet timer was last started. */
  lastText: string;
}

function endedError(reason: string | undefined): SignSpeakError {
  const message = `Sign-Speak session ended: ${reason ?? 'unknown'}`;
  if (reason === 'quota_exceeded') return new SignSpeakError('quota', message);
  if (reason === 'waiting_timeout') return new SignSpeakError('rate-limited', message);
  return new SignSpeakError('failed', message);
}

export function startRealtimeSession(options: RealtimeOptions): RealtimeSession {
  const timeouts = { ...DEFAULT_REALTIME_TIMEOUTS, ...options.timeouts };
  const fetchImpl = options.fetchImpl ?? fetch;

  let state: RealtimeState = 'connecting';
  let closed = false;
  let wantBegin = options.autoBegin === true;
  let secret: ClientSecret | undefined;
  let callUrl: string | undefined;
  let pc: PeerLike | undefined;
  let channel: ChannelLike | undefined;
  /** One per state: connect, idle, the attempt cap, or the wait for the final text. */
  let phaseTimer: ReturnType<typeof setTimeout> | undefined;
  let quietTimer: ReturnType<typeof setTimeout> | undefined;
  let eventCount = 0;
  const sentIds = new Set<string>();

  let attempt: Attempt | null = null;
  /** Items of discarded attempts. Their events are ignored. */
  const staleItems = new Set<string>();
  /** Discarded attempts that had shown no item yet: each may still send one done event. */
  let staleDonesExpected = 0;

  const setState = (next: RealtimeState, detail?: { queuePosition?: number | null }) => {
    state = next;
    if (!closed) options.onState?.(next, detail);
  };
  const arm = (ms: number, onTimeout: () => void) => {
    if (phaseTimer) clearTimeout(phaseTimer);
    phaseTimer = setTimeout(onTimeout, ms);
  };
  const stopQuiet = () => {
    if (quietTimer) clearTimeout(quietTimer);
    quietTimer = undefined;
  };

  const hangUp = () => {
    if (callUrl && secret) {
      // Best effort. Closing the peer connection also ends the call.
      fetchImpl(callUrl, { method: 'DELETE', headers: { Authorization: `Bearer ${secret.value}` } }).catch(() => {});
      callUrl = undefined;
    }
  };

  const close = () => {
    if (closed) return;
    closed = true;
    if (phaseTimer) clearTimeout(phaseTimer);
    stopQuiet();
    attempt = null;
    try {
      channel?.close();
    } catch {
      // Already closed.
    }
    try {
      pc?.close();
    } catch {
      // Already closed.
    }
    hangUp();
  };
  const fail = (error: unknown) => {
    if (closed) return;
    close();
    options.onEnd?.(
      error instanceof SignSpeakError
        ? error
        : new SignSpeakError('failed', `Realtime session failed: ${String((error as Error)?.message ?? error)}`, { cause: error }),
    );
  };

  /** Returns false (after failing the session) if the event could not be sent. */
  const send = (type: 'slr.start' | 'slr.stop'): boolean => {
    // Unique within the session, which is all the docs require. (crypto.randomUUID is not on every device.)
    const event = { event_id: `evt_${Date.now().toString(36)}_${++eventCount}`, type };
    sentIds.add(event.event_id);
    try {
      channel?.send(JSON.stringify(event));
    } catch (error) {
      fail(error);
      return false;
    }
    options.onRawEvent?.('out', event);
    return true;
  };

  /** The attempt is over: hand its text to the caller and wait, connected, for what comes next. */
  const completeAttempt = () => {
    if (!attempt) return;
    const { transcript } = attempt;
    attempt = null;
    stopQuiet();
    setState('ready');
    arm(timeouts.idleMs, () => fail(new SignSpeakError('idle', 'Nothing was being signed, so the session was closed.')));
    // Only the final model's text (slr.transcript.done) is an answer. Deltas are a preview:
    // if no done event arrived, the text is empty and the caller asks for another try.
    options.onAttemptDone?.({ text: transcript.view().doneText, confidence: transcript.confidence });
  };

  const finish = () => {
    if (closed || state !== 'signing' || !attempt) return;
    stopQuiet();
    if (!send('slr.stop')) return;
    setState('finishing');
    // No final text in time: the attempt ends with no answer. Interim text is never scored.
    arm(timeouts.finishMs, completeAttempt);
  };

  /** There is no cancel event: end the utterance and ignore whatever it still sends. */
  const discardAttempt = () => {
    if (!attempt) return;
    if (state === 'signing') send('slr.stop');
    if (attempt.itemIds.size > 0) attempt.itemIds.forEach((id) => staleItems.add(id));
    else staleDonesExpected += 1;
    attempt = null;
    stopQuiet();
  };

  const beginNow = () => {
    discardAttempt();
    if (closed) return;
    attempt = { transcript: new RealtimeTranscript(), itemIds: new Set(), lastText: '' };
    if (!send('slr.start')) return;
    setState('signing');
    options.onTranscript?.(EMPTY_TRANSCRIPT);
    arm(timeouts.maxSigningMs, finish);
  };

  const begin = () => {
    if (closed) return;
    if (state === 'connecting' || state === 'waiting') wantBegin = true;
    else beginNow();
  };

  /** Whether a transcript event belongs to the current attempt. */
  const accept = (event: ServerEvent, isDone: boolean): boolean => {
    if (!attempt) return false;
    const id = typeof event.item_id === 'string' ? event.item_id : undefined;
    if (id && staleItems.has(id)) return false;
    if (isDone && staleDonesExpected > 0 && !(id && attempt.itemIds.has(id))) {
      // The done event of a discarded attempt that never showed an item.
      staleDonesExpected -= 1;
      if (id) staleItems.add(id);
      return false;
    }
    if (id) attempt.itemIds.add(id);
    return true;
  };

  const onEvent = (event: ServerEvent) => {
    if (closed) return;
    switch (event.type) {
      case 'session.waiting':
        setState('waiting', { queuePosition: event.queue_position ?? null });
        break;
      case 'session.admitted':
        if (state !== 'connecting' && state !== 'waiting') break;
        if (wantBegin) {
          beginNow();
        } else {
          setState('ready');
          arm(timeouts.idleMs, () => fail(new SignSpeakError('idle', 'Nothing was signed, so the session was closed.')));
        }
        break;
      case 'slr.transcript.delta':
      case 'slr.transcript.done': {
        const isDone = event.type === 'slr.transcript.done';
        if (!accept(event, isDone) || !attempt) break;
        if (isDone) attempt.transcript.done(event);
        else attempt.transcript.delta(event);
        const view = attempt.transcript.view();
        options.onTranscript?.(view);
        if (state === 'finishing') {
          if (isDone) completeAttempt();
        } else if (view.text && view.text !== attempt.lastText) {
          // New text. When it then stays the same for quietMs, the player has stopped signing.
          attempt.lastText = view.text;
          stopQuiet();
          quietTimer = setTimeout(finish, timeouts.quietMs);
        }
        break;
      }
      case 'error': {
        // A fatal error ends the session. So does an error answering one of our own events,
        // because nothing else would follow it.
        const fatal = event.fatal === true || event.error?.fatal === true;
        const ours = typeof event.client_event_id === 'string' && sentIds.has(event.client_event_id);
        if (fatal || ours) {
          const code = event.error?.code ?? event.code;
          fail(
            code === 'quota_exceeded' || code === 'insufficient_credits'
              ? new SignSpeakError('quota', `Sign-Speak realtime error: ${code}`)
              : new SignSpeakError('failed', `Sign-Speak realtime error${code ? `: ${code}` : ''}`),
          );
        }
        break;
      }
      case 'session.ended':
        callUrl = undefined; // Already over; nothing to hang up.
        fail(endedError(event.reason));
        break;
      default:
        break; // session.created, slr.started, slr.stopped, usage.update: nothing to do.
    }
  };

  const connect = async () => {
    secret = await options.mint();
    if (closed) return;

    const peer = options.rtc.createPeerConnection({ iceServers: secret.iceServers });
    pc = peer;
    channel = peer.createDataChannel(SIGN_SPEAK_EVENTS_CHANNEL);
    channel.addEventListener('message', (message) => {
      let event: ServerEvent;
      try {
        event = JSON.parse(String(message.data)) as ServerEvent;
      } catch {
        if (!closed) options.onRawEvent?.('in', message.data);
        return;
      }
      if (!closed) options.onRawEvent?.('in', event);
      onEvent(event);
    });
    peer.addEventListener('connectionstatechange', () => {
      if (peer.connectionState === 'failed') fail(new SignSpeakError('network', 'The connection to Sign-Speak was lost.'));
    });

    // Audio section first, then video. There is no microphone: the audio section stays empty.
    peer.addTransceiver('audio', { direction: 'sendrecv' });
    for (const track of options.stream.getVideoTracks()) peer.addTrack(track as never, options.stream as never);

    const offer = await peer.createOffer();
    await peer.setLocalDescription(offer as never);
    // The docs allow skipping trickle ICE by sending the offer once gathering is complete.
    await new Promise<void>((done) => {
      if (peer.iceGatheringState === 'complete') return done();
      const timer = setTimeout(done, timeouts.iceGatherMs);
      peer.addEventListener('icegatheringstatechange', () => {
        if (peer.iceGatheringState === 'complete') {
          clearTimeout(timer);
          done();
        }
      });
    });
    if (closed) return;

    let response: Response;
    try {
      response = await fetchImpl(SIGN_SPEAK_REALTIME_CALLS_URL, {
        method: 'POST',
        headers: { Authorization: `Bearer ${secret.value}`, 'Content-Type': 'application/sdp' },
        body: peer.localDescription?.sdp ?? offer.sdp ?? '',
      });
    } catch (cause) {
      throw new SignSpeakError('network', `Network request failed: ${String((cause as Error)?.message ?? cause)}`, { cause });
    }
    if (!response.ok) {
      let body = null;
      try {
        body = await response.json();
      } catch {
        // No JSON body.
      }
      throw errorFromResponse(response.status, body);
    }
    const location = response.headers.get('Location');
    if (location) callUrl = new URL(location, SIGN_SPEAK_REALTIME_CALLS_URL).toString();
    const answer = await response.text();
    if (closed) return hangUp(); // Closed while the call was being created: end it now.
    await peer.setRemoteDescription({ type: 'answer', sdp: answer });
  };

  // No callback runs before this function returns: the caller does not have the
  // session object yet. The state starts as 'connecting' without an onState call.
  arm(timeouts.connectMs, () => fail(new SignSpeakError('timeout', 'Could not connect to Sign-Speak in time.')));
  connect().catch(fail);

  return { begin, finish, close };
}
