import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DIDNT_CATCH_THAT, cleanSignedAnswer, judgeSignedAnswer, rejectedReadDetail } from '@/game';
import { haptic } from '@/haptics';
import {
  DEFAULT_REALTIME_TIMEOUTS,
  EMPTY_TRANSCRIPT,
  SignSpeakError,
  createRealtimeEventLogger,
  describeSignSpeakError,
  logSignSpeakError,
  startRealtimeSession,
  type MintClientSecret,
  type RealtimeSession,
  type StreamLike,
  type TranscriptView,
} from '@/services';
import { openCamera, rtc, stopCamera } from '@/services/webrtc';
import { CONTENT_WIDTH, RADIUS, SPACE, scaled, useTheme } from '@/theme';

import type { AslCaptureProps } from './AslCapture';
import { BoneStack, Button } from './Button';
import { EmptyState } from './EmptyState';
import { HillBackground } from './HillBackground';
import { Mascot, mascotForPlay, mascotForRecognition } from './Mascot';
import { RealtimePreview } from './RealtimePreview';
import { Text } from './Text';
import { Timer } from './Timer';

type Phase =
  | { name: 'starting' } // opening the camera
  | { name: 'connecting' }
  | { name: 'waiting'; position: number | null } // Sign-Speak's waiting room
  | { name: 'signing' } // recognizing; the transcript updates live
  | { name: 'finishing' } // waiting for the final text
  | { name: 'unclear'; message: string } // "Didn't catch that": no usable answer; still connected
  | { name: 'idle'; note: string } // no session open
  | { name: 'camera-off' }
  | { name: 'error'; message: string };

/**
 * The message for the error sheet. A development build also logs the underlying
 * error (name, message, stack) and adds its summary to the sheet.
 */
function errorMessage(where: string, error: unknown): string {
  const message = describeSignSpeakError(error);
  return __DEV__ ? `${message}\n\nDevelopment detail: ${logSignSpeakError(where, error)}` : message;
}

const MAX_SIGNING_SECONDS = DEFAULT_REALTIME_TIMEOUTS.maxSigningMs / 1000;

/**
 * Signing with a live Sign-Speak session. There are no record buttons: opening
 * this view starts the camera and the session, and recognition starts as soon
 * as the session is admitted.
 *
 *   - The live transcript shows under the video with a preview of the answer.
 *     Both come from interim events and are a preview only.
 *   - The attempt ends when the transcript has stopped changing for about
 *     1.5 seconds, when the player presses Submit, or after 10 seconds. The
 *     answer is then taken from the final text alone (judgeSignedAnswer). A
 *     read that is unsure, unreadable or has the wrong letter shows
 *     "Didn't catch that" with Try again and Type instead.
 *   - Redo / Try again drops the transcript and starts a fresh attempt on the same session.
 *   - Cancel closes the session and returns to the round.
 *
 * The session is also closed when the answer is submitted, when this view closes
 * for any reason (which includes the round ending), when the app goes to the
 * background, and when it is connected with nothing being signed.
 */
export function AslRealtimeBody({
  mint, categoryText, letter, remainingSeconds, untimed, onAccept, onRejected, onSignMiss, onUseKeyboard, onClose,
  onRecognizingChange, onRecognitionOutcome,
}: AslCaptureProps & { mint: MintClientSecret }) {
  const { colors, stroke } = useTheme();
  const [stream, setStream] = useState<StreamLike | null>(null);
  const [phase, setPhase] = useState<Phase>({ name: 'starting' });
  const [transcript, setTranscript] = useState<TranscriptView>(EMPTY_TRANSCRIPT);

  const streamRef = useRef<StreamLike | null>(null);
  const session = useRef<RealtimeSession | null>(null);
  const alive = useRef(false);
  /** Bumped whenever a start is superseded, so a late camera result is dropped. */
  const run = useRef(0);

  const notify = useRef({ onRecognizingChange, onRecognitionOutcome, onAccept, onRejected, onSignMiss });
  useEffect(() => {
    notify.current = { onRecognizingChange, onRecognitionOutcome, onAccept, onRejected, onSignMiss };
  });

  /** Hang up and turn the camera off. */
  const stopAll = useCallback(() => {
    run.current += 1;
    session.current?.close();
    session.current = null;
    stopCamera(streamRef.current);
    streamRef.current = null;
  }, []);

  const connect = useCallback(
    (camera: StreamLike) => {
      session.current?.close();
      setTranscript(EMPTY_TRANSCRIPT);
      setPhase({ name: 'connecting' });
      // The callbacks below compare against `current`. startRealtimeSession calls none
      // of them before it returns, so `current` is always set by the time they run.
      const current: RealtimeSession = startRealtimeSession({
        mint,
        stream: camera,
        rtc,
        autoBegin: true,
        // Development only: every raw event of the session, for diagnosing recognition.
        onRawEvent: __DEV__ ? createRealtimeEventLogger() : undefined,
        onState: (state, detail) => {
          if (session.current !== current) return;
          notify.current.onRecognizingChange?.(state === 'finishing');
          if (state === 'waiting') setPhase({ name: 'waiting', position: detail?.queuePosition ?? null });
          else if (state === 'signing') setPhase({ name: 'signing' });
          else if (state === 'finishing') setPhase({ name: 'finishing' });
          if (state === 'signing') haptic('tap');
        },
        onTranscript: (view) => {
          if (session.current === current) setTranscript(view);
        },
        onAttemptDone: (result) => {
          if (session.current !== current) return;
          notify.current.onRecognizingChange?.(false);
          // `result` is the final text only (slr.transcript.done). It must pass the confidence
          // floor, normalize to a one or two word answer, and start with the round letter.
          const verdict = judgeSignedAnswer(result, letter);
          if (verdict.kind !== 'accepted') {
            notify.current.onRecognitionOutcome?.(mascotForRecognition({ kind: 'failed' }));
            notify.current.onSignMiss?.();
            if (notify.current.onRejected) {
              // The caller takes it from here and closes the view: hang up first.
              current.close();
              session.current = null;
              notify.current.onRejected(verdict, result.text);
              return;
            }
            setTranscript(EMPTY_TRANSCRIPT);
            setPhase({ name: 'unclear', message: rejectedReadDetail(verdict, letter) });
            return;
          }
          // The answer is final: hang up, then submit. The caller closes the view.
          current.close();
          session.current = null;
          notify.current.onAccept(verdict.answer, result.text);
        },
        onEnd: (error) => {
          if (session.current !== current) return;
          session.current = null;
          notify.current.onRecognizingChange?.(false);
          if (error.code === 'aborted') return;
          if (error.code === 'idle') {
            setPhase({ name: 'idle', note: 'The connection was closed because nothing was being signed. Press Redo to sign again.' });
            return;
          }
          setPhase({ name: 'error', message: errorMessage('the realtime session', error) });
          notify.current.onRecognitionOutcome?.(mascotForRecognition({ kind: 'failed' }));
        },
      });
      session.current = current;
    },
    [mint, letter],
  );

  /** Opens the camera if it is off, then connects. Recognition starts on admission. */
  const start = useCallback(async () => {
    const id = ++run.current;
    const superseded = () => !alive.current || id !== run.current;
    try {
      let camera = streamRef.current;
      if (!camera) {
        camera = await openCamera();
        if (superseded()) return stopCamera(camera);
        streamRef.current = camera;
        setStream(camera);
      }
      connect(camera);
    } catch (error) {
      if (superseded()) return;
      if (error instanceof SignSpeakError && error.code === 'camera') {
        if (__DEV__) logSignSpeakError('opening the camera', error);
        setPhase({ name: 'camera-off' });
      } else {
        setPhase({ name: 'error', message: errorMessage('starting the signing view', error) });
      }
    }
  }, [connect]);

  // Start the camera and the session when the view opens; hang up and stop the camera when it closes.
  useEffect(() => {
    alive.current = true;
    // On the next tick: start() ends in state updates, which do not belong in the effect body.
    const kickoff = setTimeout(() => void start(), 0);
    return () => {
      clearTimeout(kickoff);
      alive.current = false;
      stopAll();
      notify.current.onRecognizingChange?.(false);
    };
  }, [start, stopAll]);

  // Backgrounded: hang up and release the camera. ('inactive' is ignored: iOS reports it
  // for the camera permission prompt itself.)
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) => {
      if (next !== 'background') return;
      stopAll();
      setStream(null);
      setTranscript(EMPTY_TRANSCRIPT);
      notify.current.onRecognizingChange?.(false);
      setPhase({ name: 'idle', note: 'Signing stopped while the app was in the background. Press Redo to sign again.' });
    });
    return () => subscription.remove();
  }, [stopAll]);

  /** Drop the transcript and sign again: on the open session if there is one, otherwise reconnect. */
  const redo = () => {
    haptic('tap');
    // Starting over after something was recognized uses up the first try. Try again after a
    // rejected read was already counted, and Redo with nothing recognized costs nothing.
    if ((phase.name === 'signing' || phase.name === 'finishing') && transcript.text) notify.current.onSignMiss?.();
    setTranscript(EMPTY_TRANSCRIPT);
    notify.current.onRecognizingChange?.(false);
    if (session.current) {
      session.current.begin();
    } else {
      setPhase({ name: 'starting' });
      void start();
    }
  };

  const signing = phase.name === 'signing';
  const unclear = phase.name === 'unclear';
  const attempt = signing || phase.name === 'finishing' || unclear;
  const showCamera = stream !== null && (phase.name === 'connecting' || phase.name === 'waiting' || attempt);
  // A preview from interim text. The submitted answer comes from the final text only.
  const preview = cleanSignedAnswer(transcript.text, letter);

  const instruction =
    phase.name === 'starting'
      ? 'Starting the camera…'
      : phase.name === 'connecting'
        ? 'Connecting. Get ready to sign.'
        : phase.name === 'waiting'
          ? phase.position ? `Waiting in line. Position ${phase.position}.` : 'Waiting in line…'
          : phase.name === 'signing'
            ? `Sign something that starts with ${letter}. It is submitted when you stop.`
            : phase.name === 'finishing'
              ? 'Getting your answer…'
              : phase.name === 'idle'
                  ? phase.note
                  : '';

  // These show Marley and a message with their own buttons, so Cancel joins that stack.
  const messageShown = phase.name === 'error' || phase.name === 'camera-off';
  // Closing the view hangs up (the effect cleanup above) and returns to the round.
  const close = <Button label="Cancel" variant="secondary" onPress={onClose} />;

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]}>
      <HillBackground />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.top}>
          <View style={styles.titles}>
            <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>{categoryText}</Text>
            <Text style={[styles.sub, { color: colors.textOnHill }]}>Starts with {letter}</Text>
          </View>
          {/* Marley sits beside the timer, never over the camera preview. */}
          <Mascot
            state={mascotForPlay({ recognizing: phase.name === 'finishing', reaction: null, remainingSeconds })}
            size={56}
            animated
          />
          {untimed ? null : <Timer remainingSeconds={remainingSeconds} compact paused />}
        </View>

        {instruction ? (
          <Text accessibilityLiveRegion="polite" style={[styles.body, { color: colors.text }]}>{instruction}</Text>
        ) : null}
        {phase.name === 'unclear' ? (
          <View accessible accessibilityLiveRegion="assertive">
            <Text accessibilityRole="header" style={[styles.unclearTitle, { color: colors.text }]}>{DIDNT_CATCH_THAT}</Text>
            <Text style={[styles.body, { color: colors.text }]}>{phase.message}</Text>
          </View>
        ) : null}

        {showCamera && stream ? (
          <View style={[styles.cameraFrame, { borderColor: signing ? colors.danger : colors.border, borderWidth: signing ? 6 : stroke }]}>
            <RealtimePreview stream={stream} />
            {signing ? (
              <View style={[styles.badge, { backgroundColor: colors.danger }]}>
                <Text style={[styles.badgeText, { color: colors.onDanger }]}>● Live</Text>
              </View>
            ) : null}
          </View>
        ) : null}

        {attempt && !unclear ? (
          <View style={[styles.box, { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: stroke }]}>
            <View accessible accessibilityLiveRegion="polite" accessibilityLabel={`Recognized so far: ${transcript.text || 'nothing yet'}`}>
              <Text style={[styles.label, { color: colors.textMuted }]}>Recognized so far</Text>
              {/* Locked text, then the part that may still change in a lighter colour. */}
              <Text style={[styles.transcript, { color: colors.text }]}>
                {transcript.finalText}
                {transcript.finalText && transcript.interimText ? ' ' : ''}
                <Text style={{ color: colors.textMuted, fontWeight: '700' }}>{transcript.interimText}</Text>
                {transcript.text ? '' : '…'}
              </Text>
            </View>
            <View accessible accessibilityLabel={preview ? `Preview: ${preview}` : 'No answer yet'}>
              <Text style={[styles.label, { color: colors.textMuted }]}>Preview</Text>
              <Text style={[styles.answer, { color: colors.textMuted }]}>{preview || 'No answer yet'}</Text>
            </View>
          </View>
        ) : null}

        {phase.name === 'camera-off' ? (
          <EmptyState
            title="Camera is off"
            message="Same-Same needs the camera to see you sign. Video is sent to Sign-Speak for recognition and is not saved by the app. Allow the camera and try again, or type this answer instead."
            actionLabel="Try again"
            onAction={redo}
            secondaryLabel="Type instead"
            onSecondary={() => onUseKeyboard('Camera access is off, so this answer switched to typing.')}>
            {Platform.OS !== 'web' ? <Button label="Open Settings" variant="secondary" onPress={() => Linking.openSettings()} /> : null}
            {close}
          </EmptyState>
        ) : null}

        {phase.name === 'error' ? (
          <EmptyState
            title="That did not work"
            message={phase.message}
            actionLabel="Try again"
            onAction={redo}
            secondaryLabel="Type this answer instead"
            onSecondary={() => onUseKeyboard(`${phase.message} Switched to typing.`)}>
            {close}
          </EmptyState>
        ) : null}

        <BoneStack>
          {signing ? (
            <Button
              label="Submit"
              disabled={!transcript.text}
              onPress={() => {
                haptic('tap');
                session.current?.finish();
              }}
              hint={`Submits your answer now. It is also submitted when you stop signing, or after ${MAX_SIGNING_SECONDS} seconds.`}
            />
          ) : null}
          {attempt || phase.name === 'idle' ? (
            <Button
              label={unclear ? 'Try again' : 'Redo'}
              variant={unclear ? 'primary' : 'secondary'}
              onPress={redo}
              hint="Clears what was recognized and starts again"
            />
          ) : null}
          {!messageShown ? (
            <Button label="Type instead" variant="secondary" onPress={() => onUseKeyboard()} />
          ) : null}
          {messageShown ? null : close}
        </BoneStack>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: SPACE.lg, gap: SPACE.md, width: '100%', maxWidth: CONTENT_WIDTH, alignSelf: 'center' },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACE.md },
  titles: { flex: 1 },
  title: { fontSize: 24, fontWeight: '800' },
  sub: { fontSize: 16 },
  body: { fontSize: 18, lineHeight: 26 },
  unclearTitle: { fontSize: 24, fontWeight: '800' },
  cameraFrame: { borderRadius: RADIUS, overflow: 'hidden', aspectRatio: 3 / 4, width: '100%', maxHeight: scaled(380), alignSelf: 'center' },
  badge: { position: 'absolute', top: SPACE.sm, left: SPACE.sm, borderRadius: 8, paddingHorizontal: SPACE.sm, paddingVertical: SPACE.xs },
  badgeText: { fontSize: 16, fontWeight: '800' },
  box: { borderRadius: RADIUS, padding: SPACE.md, gap: SPACE.md },
  label: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  transcript: { fontSize: 22, fontWeight: '700', minHeight: 30 },
  answer: { fontSize: 28, fontWeight: '900', minHeight: 36 },
});
