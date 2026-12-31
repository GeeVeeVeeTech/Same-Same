import { CameraView, useCameraPermissions } from 'expo-camera';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Modal, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DIDNT_CATCH_THAT, judgeSignedAnswer, recognitionHint, rejectedReadDetail, type SignedAnswerVerdict } from '@/game';
import { haptic } from '@/haptics';
import {
  SignSpeakError,
  describeSignSpeakError,
  type RecognitionStatus,
  type MintClientSecret,
  type SignSpeakService,
} from '@/services';
import { CONTENT_WIDTH, RADIUS, SPACE, scaled, useTheme } from '@/theme';

import { BoneStack, Button } from './Button';
import { AslRealtimeBody } from './AslRealtimeCapture';
import { EmptyState } from './EmptyState';
import { HillBackground } from './HillBackground';
import { Mascot, mascotForPlay, mascotForRecognition, type MascotReaction } from './Mascot';
import { Text } from './Text';
import { Timer } from './Timer';

export interface AslCaptureProps {
  visible: boolean;
  categoryText: string;
  letter: string;
  /** Clip upload (and the mock). Used when `realtimeMint` is null. */
  service: SignSpeakService;
  /** Mints client secrets for realtime sessions. Null selects clip upload. */
  realtimeMint?: MintClientSecret | null;
  remainingSeconds: number;
  /** No round clock (the practice round in Learn mode): the timer is not shown. */
  untimed?: boolean;
  /**
   * Recognition returned an answer that passed the confidence floor, normalization and
   * the round letter. It is submitted straight away.
   */
  onAccept: (text: string, heard: string) => void;
  /**
   * Optional. When set, a read that is not accepted is handed to the caller, which closes
   * the view, and the view does not show its own "Didn't catch that". `heard` is the
   * recognized text. How to play uses this to count attempts.
   */
  onRejected?: (verdict: Exclude<SignedAnswerVerdict, { kind: 'accepted' }>, heard: string) => void;
  /**
   * A signing attempt ended without an answer: a read that was not accepted, or the player
   * started over after something was recognized. Technical failures are not attempts.
   * The sign streak uses this to tell a first try from a retry.
   */
  onSignMiss?: () => void;
  /** Switch this answer to the keyboard. `reason` explains why, when it was not the player's choice. */
  onUseKeyboard: (reason?: string) => void;
  onClose: () => void;
  /** Recognition started or stopped (drives the mascot's thinking state). */
  onRecognizingChange?: (recognizing: boolean) => void;
  /** Recognition finished: success, or retry on low confidence or failure. */
  onRecognitionOutcome?: (reaction: MascotReaction) => void;
}

type Phase =
  | { name: 'ready' }
  | { name: 'recording' }
  | { name: 'recognizing' }
  /** `unclear`: recognition worked but gave no usable answer (see judgeSignedAnswer). */
  | { name: 'error'; message: string; unclear?: boolean };

const STATUS_STEPS: readonly RecognitionStatus[] = ['preparing', 'sending', 'queued', 'recognizing', 'received'];
const STEP_NAME: Record<RecognitionStatus, string> = {
  preparing: 'Clip ready',
  sending: 'Sent',
  queued: 'Waiting in line',
  recognizing: 'Recognizing',
  received: 'Answer received',
};
const STATUS_TEXT: Record<RecognitionStatus, string> = {
  preparing: 'Getting your clip ready…',
  sending: 'Sending your clip…',
  queued: 'Sent. Waiting in line…',
  recognizing: 'Recognizing your signing…',
  received: 'Answer received. Submitting…',
};

/** Longest clip sent for recognition. One word or a short fingerspelling fits easily. */
const MAX_CLIP_SECONDS = 8;
const CAN_RECORD = Platform.OS !== 'web'; // expo-camera cannot record video on web

/**
 * The signing sheet. With `realtimeMint` it runs a live Sign-Speak session and
 * shows interim text as the player signs (AslRealtimeCapture.tsx). Without it,
 * it records a clip and uploads it (the fallback, below). Either way the
 * recognized answer is submitted at once and every failure path offers typing.
 * The round timer is paused by the caller while this sheet is open.
 */
export function AslCapture(props: AslCaptureProps) {
  return (
    <Modal visible={props.visible} animationType="slide" onRequestClose={props.onClose} presentationStyle="fullScreen">
      {/* Mounted only while open, so each capture starts from a clean state. */}
      {!props.visible ? null : props.realtimeMint ? (
        <AslRealtimeBody {...props} mint={props.realtimeMint} />
      ) : (
        <AslCaptureBody {...props} />
      )}
    </Modal>
  );
}

function AslCaptureBody({
  categoryText, letter, service, remainingSeconds, untimed, onAccept, onRejected, onSignMiss, onUseKeyboard, onClose,
  onRecognizingChange, onRecognitionOutcome,
}: AslCaptureProps) {
  const { colors, stroke } = useTheme();
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const abort = useRef<AbortController | null>(null);
  const closed = useRef(true);
  const [cameraReady, setCameraReady] = useState(false);
  const [phase, setPhase] = useState<Phase>({ name: 'ready' });
  const [status, setStatus] = useState<RecognitionStatus>('preparing');
  const [elapsed, setElapsed] = useState(0);

  const notify = useRef({ onRecognizingChange, onRecognitionOutcome, onAccept, onRejected, onSignMiss });
  useEffect(() => {
    notify.current = { onRecognizingChange, onRecognitionOutcome, onAccept, onRejected, onSignMiss };
  });

  // Stop the camera and any request when the sheet closes.
  useEffect(() => {
    closed.current = false;
    return () => {
      closed.current = true;
      notify.current.onRecognizingChange?.(false);
      abort.current?.abort();
      abort.current = null;
      try {
        // The camera mounted after this effect ran, so read the ref at cleanup time.
        // eslint-disable-next-line react-hooks/exhaustive-deps
        camera.current?.stopRecording();
      } catch {
        // Not recording.
      }
    };
  }, []);

  // Seconds spent waiting, shown in the status box so a long wait is visibly still alive.
  const waiting = phase.name === 'recognizing';
  useEffect(() => {
    if (!waiting) return;
    const started = Date.now();
    const tick = setInterval(() => setElapsed(Math.floor((Date.now() - started) / 1000)), 500);
    return () => {
      clearInterval(tick);
      setElapsed(0);
    };
  }, [waiting]);

  const recognize = useCallback(
    async (uri: string) => {
      const controller = new AbortController();
      abort.current = controller;
      setStatus('preparing');
      setPhase({ name: 'recognizing' });
      notify.current.onRecognizingChange?.(true);
      try {
        const result = await service.recognize(
          { uri },
          {
            signal: controller.signal,
            hint: recognitionHint(letter, categoryText),
            onStatus: (next) => !controller.signal.aborted && setStatus(next),
          },
        );
        if (controller.signal.aborted) return;
        notify.current.onRecognizingChange?.(false);
        // Confidence floor, then normalization, then the round letter.
        const verdict = judgeSignedAnswer(result, letter);
        if (verdict.kind !== 'accepted') {
          notify.current.onRecognitionOutcome?.(mascotForRecognition({ kind: 'failed' }));
          notify.current.onSignMiss?.();
          if (notify.current.onRejected) return notify.current.onRejected(verdict, result.text);
          setPhase({ name: 'error', unclear: true, message: rejectedReadDetail(verdict, letter) });
          return;
        }
        // No review step: the answer is submitted. The caller closes the sheet.
        notify.current.onAccept(verdict.answer, result.text);
      } catch (error) {
        notify.current.onRecognizingChange?.(false);
        if (controller.signal.aborted || (error instanceof SignSpeakError && error.code === 'aborted')) return;
        setPhase({ name: 'error', message: describeSignSpeakError(error) });
        notify.current.onRecognitionOutcome?.(mascotForRecognition({ kind: 'failed' }));
      }
    },
    [service, letter, categoryText],
  );

  const startRecording = useCallback(async () => {
    if (!camera.current || !cameraReady) return;
    setPhase({ name: 'recording' });
    haptic('tap');
    try {
      // Resolves when stopRecording() is called or MAX_CLIP_SECONDS is reached.
      const video = await camera.current.recordAsync({ maxDuration: MAX_CLIP_SECONDS });
      if (closed.current) return; // Sheet closed mid-recording: do not send the clip.
      if (!video?.uri) throw new Error('No video was recorded.');
      await recognize(video.uri);
    } catch {
      if (closed.current) return;
      setPhase({ name: 'error', message: 'The camera could not record a clip.' });
      haptic('error');
    }
  }, [cameraReady, recognize]);

  const stopRecording = useCallback(() => {
    haptic('tap');
    camera.current?.stopRecording();
  }, []);

  const granted = permission?.granted === true;
  const blocked = permission != null && !permission.granted && !permission.canAskAgain;
  const denied = permission != null && !permission.granted && permission.status === 'denied';
  // These show Marley and a message with their own buttons, so Close joins that stack.
  const messageShown = phase.name === 'error' || (phase.name === 'ready' && (denied || !CAN_RECORD));
  const close = <Button label="Close" variant="secondary" onPress={onClose} />;
  const showCamera = CAN_RECORD && granted && (phase.name === 'ready' || phase.name === 'recording');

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
              state={mascotForPlay({ recognizing: phase.name === 'recognizing', reaction: null, remainingSeconds })}
              size={56}
              animated
            />
            {untimed ? null : <Timer remainingSeconds={remainingSeconds} compact paused />}
          </View>

          <Text accessibilityLiveRegion="polite" style={[styles.body, { color: colors.text }]}>
            {phase.name === 'recording'
              ? 'Recording. Sign your answer, then stop.'
              : phase.name === 'recognizing'
                ? 'Your answer is entered as soon as it comes back.'
                : phase.name === 'ready'
                  ? `The timer is paused. Sign something that starts with ${letter}.`
                  : ''}
          </Text>

          {showCamera ? (
            <View style={[styles.cameraFrame, { borderColor: phase.name === 'recording' ? colors.danger : colors.border, borderWidth: phase.name === 'recording' ? 6 : stroke }]}>
              <CameraView
                ref={camera}
                style={styles.camera}
                facing="front"
                mode="video"
                mute
                mirror
                videoQuality="480p"
                onCameraReady={() => setCameraReady(true)}
                onMountError={() => setPhase({ name: 'error', message: 'The camera could not start on this device.' })}
              />
              {phase.name === 'recording' ? (
                <View style={[styles.recBadge, { backgroundColor: colors.danger }]}>
                  <Text style={[styles.recText, { color: colors.onDanger }]}>● Recording</Text>
                </View>
              ) : null}
            </View>
          ) : null}

          {phase.name === 'ready' && CAN_RECORD && !granted && denied ? (
            <EmptyState
              title="Camera is off"
              message={
                blocked
                  ? 'Camera access is turned off for Same-Same. Turn it on in Settings to sign your answers, or type instead.'
                  : 'Same-Same needs the camera to see you sign. You can allow it, or type this answer instead.'
              }
              actionLabel={blocked ? 'Open Settings' : 'Allow camera'}
              onAction={() => (blocked ? Linking.openSettings() : requestPermission())}
              secondaryLabel="Type instead"
              onSecondary={() => onUseKeyboard('Camera access is off, so this answer switched to typing.')}>
              {close}
            </EmptyState>
          ) : null}
          {phase.name === 'ready' && CAN_RECORD && !granted && !denied ? (
            <View style={styles.block}>
              <Text style={[styles.body, { color: colors.text }]}>
                Same-Same needs the camera to see you sign. Video is sent to Sign-Speak for recognition and is not saved by the app.
              </Text>
              <Button
                label="Allow camera"
                onPress={async () => {
                  const response = await requestPermission();
                  if (!response.granted) haptic('warning');
                }}
              />
            </View>
          ) : null}

          {phase.name === 'ready' && !CAN_RECORD ? (
            <EmptyState
              title="No camera here"
              message="Recording video is not available in the web version. Use the mobile app to sign, or type instead."
              actionLabel="Type instead"
              onAction={() => onUseKeyboard()}>
              {close}
            </EmptyState>
          ) : null}

          {phase.name === 'recognizing' ? (
            <View
              accessible
              accessibilityRole="progressbar"
              accessibilityLiveRegion="polite"
              accessibilityLabel={`Submission status: ${STATUS_TEXT[status]}`}
              style={[styles.statusBox, { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: stroke }]}>
              <Text style={[styles.statusLabel, { color: colors.textMuted }]}>Submission status</Text>
              <Text style={[styles.statusText, { color: colors.text }]}>{STATUS_TEXT[status]}</Text>
              {STATUS_STEPS.map((step, i) => {
                const at = STATUS_STEPS.indexOf(status);
                const mark = i < at ? '✓' : i === at ? '●' : '○';
                return (
                  <Text key={step} style={[styles.statusStep, { color: i <= at ? colors.text : colors.textMuted }]}>
                    {mark} {STEP_NAME[step]}
                  </Text>
                );
              })}
              <Text style={[styles.sub, { color: colors.textMuted }]}>{elapsed} s</Text>
            </View>
          ) : null}

          {phase.name === 'error' ? (
            <EmptyState
              title={phase.unclear ? DIDNT_CATCH_THAT : 'That did not work'}
              message={phase.message}
              actionLabel="Try again"
              onAction={() => setPhase({ name: 'ready' })}
              secondaryLabel="Type instead"
              onSecondary={() => (phase.unclear ? onUseKeyboard() : onUseKeyboard(`${phase.message} Switched to typing.`))}>
              {close}
            </EmptyState>
          ) : null}

          <BoneStack>
            {phase.name === 'ready' && CAN_RECORD && granted ? (
              <Button label={cameraReady ? 'Start recording' : 'Starting camera…'} disabled={!cameraReady} onPress={startRecording} />
            ) : null}
            {phase.name === 'recording' ? (
              <Button label="Stop and recognize" variant="danger" onPress={stopRecording} hint={`Recording stops by itself after ${MAX_CLIP_SECONDS} seconds`} />
            ) : null}
            {phase.name === 'ready' && service.kind === 'mock' ? (
              <Button
                label="Skip camera (mock result)"
                variant="secondary"
                hint="Development only. Gets a result from the mock service without recording."
                onPress={() => recognize('mock://no-clip')}
              />
            ) : null}
            {phase.name === 'recognizing' ? (
              <Button
                label="Cancel"
                variant="secondary"
                onPress={() => {
                  abort.current?.abort();
                  setPhase({ name: 'ready' });
                }}
              />
            ) : null}
            {!messageShown ? (
              <Button
                label="Type instead"
                variant="secondary"
                onPress={() => onUseKeyboard(blocked ? 'Camera access is off, so this answer switched to typing.' : undefined)}
              />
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
  block: { gap: SPACE.md },
  statusBox: { borderRadius: RADIUS, padding: SPACE.md, gap: SPACE.xs },
  statusLabel: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  statusText: { fontSize: 22, fontWeight: '800', marginBottom: SPACE.xs },
  statusStep: { fontSize: 17, fontWeight: '600' },
  cameraFrame: { borderRadius: RADIUS, overflow: 'hidden', aspectRatio: 3 / 4, width: '100%', maxHeight: scaled(380), alignSelf: 'center' },
  camera: { flex: 1 },
  recBadge: { position: 'absolute', top: SPACE.sm, left: SPACE.sm, borderRadius: 8, paddingHorizontal: SPACE.sm, paddingVertical: SPACE.xs },
  recText: { fontSize: 16, fontWeight: '800' },
});
