import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { cleanSignedAnswer } from '@/game';
import { haptic } from '@/haptics';
import {
  DEFAULT_REALTIME_TIMEOUTS,
  SignSpeakError,
  describeSignSpeakError,
  isLowConfidence,
  startRealtimeSession,
  type MintClientSecret,
  type RealtimeSession,
  type StreamLike,
} from '@/services';
import { openCamera, rtc, stopCamera } from '@/services/webrtc';
import { RADIUS, SPACE, useTheme } from '@/theme';

import type { AslCaptureProps } from './AslCapture';
import { Button } from './Button';
import { EmptyState } from './EmptyState';
import { Mascot, mascotForPlay, mascotForRecognition } from './Mascot';
import { RealtimePreview } from './RealtimePreview';
import { Timer } from './Timer';

type Phase =
  | { name: 'starting' } // opening the camera
  | { name: 'connecting' }
  | { name: 'waiting'; position: number | null } // Sign-Speak's waiting room
  | { name: 'ready' } // connected; the player has not started signing
  | { name: 'signing' }
  | { name: 'finishing' } // waiting for the final text
  | { name: 'idle'; note: string } // no session open; the player can start one
  | { name: 'camera-off' }
  | { name: 'error'; message: string };

const MAX_SIGNING_SECONDS = DEFAULT_REALTIME_TIMEOUTS.maxSigningMs / 1000;

/**
 * Signing with a live Sign-Speak session. The camera streams to Sign-Speak over
 * WebRTC, interim text shows while the player signs, and the final text is
 * cleaned (signedAnswer.ts) and submitted.
 *
 * One session covers one answer. It is closed when the answer is final, when
 * this sheet closes (which includes the round ending), when the app goes to the
 * background, and when the player connects but does not start signing. Nothing
 * stays connected while idle.
 */
export function AslRealtimeBody({
  mint, categoryText, letter, remainingSeconds, onAccept, onUseKeyboard, onClose,
  onRecognizingChange, onRecognitionOutcome,
}: AslCaptureProps & { mint: MintClientSecret }) {
  const { colors, stroke } = useTheme();
  const [stream, setStream] = useState<StreamLike | null>(null);
  const [phase, setPhase] = useState<Phase>({ name: 'starting' });
  const [interim, setInterim] = useState('');

  const streamRef = useRef<StreamLike | null>(null);
  const session = useRef<RealtimeSession | null>(null);
  const alive = useRef(false);
  /** Bumped whenever a start is superseded, so a late camera or session result is dropped. */
  const run = useRef(0);

  const notify = useRef({ onRecognizingChange, onRecognitionOutcome, onAccept });
  useEffect(() => {
    notify.current = { onRecognizingChange, onRecognitionOutcome, onAccept };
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
    (camera: StreamLike, autoBegin: boolean) => {
      session.current?.close();
      setInterim('');
      setPhase({ name: 'connecting' });
      const current = startRealtimeSession({
        mint,
        stream: camera,
        rtc,
        autoBegin,
        onState: (state, detail) => {
          if (session.current !== current) return;
          notify.current.onRecognizingChange?.(state === 'finishing');
          if (state === 'waiting') setPhase({ name: 'waiting', position: detail?.queuePosition ?? null });
          else if (state !== 'connecting') setPhase({ name: state } as Phase);
          if (state === 'signing') haptic('tap');
        },
        onInterim: (text) => {
          if (session.current === current) setInterim(text);
        },
      });
      session.current = current;

      current.result.then(
        (result) => {
          if (session.current !== current) return;
          session.current = null; // The session closed itself once the text was final.
          notify.current.onRecognizingChange?.(false);
          // The API often returns a phrase or spelled-out letters; pick the answer out of it.
          const answer = cleanSignedAnswer(result.text, letter);
          if (!answer) {
            setPhase({ name: 'error', message: 'I could not pick out a one or two word answer. Please sign it again.' });
            notify.current.onRecognitionOutcome?.(mascotForRecognition({ kind: 'failed' }));
            return;
          }
          // No review step: the answer is submitted. The caller closes the sheet.
          notify.current.onAccept(answer, isLowConfidence(result));
        },
        (error: unknown) => {
          if (session.current !== current) return;
          session.current = null;
          notify.current.onRecognizingChange?.(false);
          const code = error instanceof SignSpeakError ? error.code : undefined;
          if (code === 'aborted') return;
          if (code === 'idle') {
            setPhase({ name: 'idle', note: 'The connection was closed while you were getting ready. Start when you are ready to sign.' });
            return;
          }
          setPhase({ name: 'error', message: describeSignSpeakError(error) });
          notify.current.onRecognitionOutcome?.(mascotForRecognition({ kind: 'failed' }));
        },
      );
    },
    [mint, letter],
  );

  /** Opens the camera if it is off, then connects. */
  const start = useCallback(
    async (autoBegin: boolean) => {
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
        connect(camera, autoBegin);
      } catch (error) {
        if (superseded()) return;
        if (error instanceof SignSpeakError && error.code === 'camera') setPhase({ name: 'camera-off' });
        else setPhase({ name: 'error', message: describeSignSpeakError(error) });
      }
    },
    [connect],
  );

  // Open the camera and connect when the sheet opens; hang up and stop the camera when it closes.
  useEffect(() => {
    alive.current = true;
    // On the next tick: start() ends in state updates, which do not belong in the effect body.
    const kickoff = setTimeout(() => void start(false), 0);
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
      setInterim('');
      notify.current.onRecognizingChange?.(false);
      setPhase({ name: 'idle', note: 'Signing stopped while the app was in the background.' });
    });
    return () => subscription.remove();
  }, [stopAll]);

  const restart = (autoBegin: boolean) => {
    setPhase({ name: 'starting' });
    void start(autoBegin);
  };

  const live = phase.name === 'connecting' || phase.name === 'waiting' || phase.name === 'ready' || phase.name === 'signing' || phase.name === 'finishing';
  const signing = phase.name === 'signing';

  const instruction =
    phase.name === 'starting'
      ? 'Starting the camera…'
      : phase.name === 'connecting'
        ? 'Connecting to sign recognition…'
        : phase.name === 'waiting'
          ? phase.position ? `Waiting in line. Position ${phase.position}.` : 'Waiting in line…'
          : phase.name === 'ready'
            ? `The timer is paused. Sign something that starts with ${letter}.`
            : phase.name === 'signing'
              ? 'Sign your answer now, then press Done.'
              : phase.name === 'finishing'
                ? 'Getting your answer. It is entered as soon as it comes back.'
                : phase.name === 'idle'
                  ? phase.note
                  : '';

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.top}>
          <View style={styles.titles}>
            <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>{categoryText}</Text>
            <Text style={[styles.sub, { color: colors.textMuted }]}>Starts with {letter}</Text>
          </View>
          {/* Marley sits beside the timer, never over the camera preview. */}
          <Mascot
            state={mascotForPlay({ recognizing: phase.name === 'finishing', reaction: null, remainingSeconds })}
            size={56}
            animated
          />
          <Timer remainingSeconds={remainingSeconds} compact paused />
        </View>

        {instruction ? (
          <Text accessibilityLiveRegion="polite" style={[styles.body, { color: colors.text }]}>{instruction}</Text>
        ) : null}

        {stream && live ? (
          <View style={[styles.cameraFrame, { borderColor: signing ? colors.danger : colors.border, borderWidth: signing ? 6 : stroke }]}>
            <RealtimePreview stream={stream} />
            {signing ? (
              <View style={[styles.badge, { backgroundColor: colors.danger }]}>
                <Text style={[styles.badgeText, { color: colors.onDanger }]}>● Live</Text>
              </View>
            ) : null}
          </View>
        ) : null}

        {signing || phase.name === 'finishing' ? (
          <View
            accessible
            accessibilityLiveRegion="polite"
            accessibilityLabel={`Recognized so far: ${interim || 'nothing yet'}`}
            style={[styles.interimBox, { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: stroke }]}>
            <Text style={[styles.interimLabel, { color: colors.textMuted }]}>Recognized so far</Text>
            <Text style={[styles.interimText, { color: interim ? colors.text : colors.textMuted }]}>{interim || '…'}</Text>
          </View>
        ) : null}

        {phase.name === 'connecting' || phase.name === 'waiting' ? <Button label="Connecting…" disabled onPress={() => {}} /> : null}
        {phase.name === 'ready' ? (
          <Button
            label="Start signing"
            onPress={() => session.current?.begin()}
            hint="Starts recognizing. Press Done when you have signed your answer."
          />
        ) : null}
        {signing ? (
          <Button
            label="Done"
            variant="danger"
            onPress={() => {
              haptic('tap');
              session.current?.finish();
            }}
            hint={`Stops by itself after ${MAX_SIGNING_SECONDS} seconds`}
          />
        ) : null}
        {phase.name === 'finishing' ? (
          <Button
            label="Cancel"
            variant="secondary"
            onPress={() => {
              session.current?.close();
              session.current = null;
              setInterim('');
              setPhase({ name: 'idle', note: 'Cancelled. Start again when you are ready to sign.' });
            }}
          />
        ) : null}
        {phase.name === 'idle' ? (
          <Button label="Start signing" onPress={() => restart(true)} hint="Connects, then starts recognizing straight away" />
        ) : null}

        {phase.name === 'camera-off' ? (
          <>
            <EmptyState
              title="Camera is off"
              message="Same-Same needs the camera to see you sign. Video is sent to Sign-Speak for recognition and is not saved by the app. Allow the camera and try again, or type this answer instead."
              actionLabel="Try again"
              onAction={() => restart(false)}
              secondaryLabel="Type instead"
              onSecondary={() => onUseKeyboard('Camera access is off, so this answer switched to typing.')}
            />
            {Platform.OS !== 'web' ? <Button label="Open Settings" variant="secondary" onPress={() => Linking.openSettings()} /> : null}
          </>
        ) : null}

        {phase.name === 'error' ? (
          <EmptyState
            title="That did not work"
            message={phase.message}
            actionLabel="Try again"
            onAction={() => restart(false)}
            secondaryLabel="Type this answer instead"
            onSecondary={() => onUseKeyboard(`${phase.message} Switched to typing.`)}
          />
        ) : null}

        {phase.name !== 'error' && phase.name !== 'camera-off' ? (
          <Button label="Type instead" variant="secondary" onPress={() => onUseKeyboard()} />
        ) : null}
        <Button label="Close" variant="secondary" onPress={onClose} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: SPACE.lg, gap: SPACE.md },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACE.md },
  titles: { flex: 1 },
  title: { fontSize: 24, fontWeight: '800' },
  sub: { fontSize: 16 },
  body: { fontSize: 18, lineHeight: 26 },
  cameraFrame: { borderRadius: RADIUS, overflow: 'hidden', aspectRatio: 3 / 4, width: '100%', maxHeight: 380, alignSelf: 'center' },
  badge: { position: 'absolute', top: SPACE.sm, left: SPACE.sm, borderRadius: 8, paddingHorizontal: SPACE.sm, paddingVertical: SPACE.xs },
  badgeText: { fontSize: 16, fontWeight: '800' },
  interimBox: { borderRadius: RADIUS, padding: SPACE.md, gap: SPACE.xs },
  interimLabel: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  interimText: { fontSize: 26, fontWeight: '800', minHeight: 34 },
});
