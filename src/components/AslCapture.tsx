import { CameraView, useCameraPermissions } from 'expo-camera';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { haptic } from '@/haptics';
import {
  SignSpeakError,
  describeSignSpeakError,
  isLowConfidence,
  type RecognitionResult,
  type SignSpeakService,
} from '@/services';
import { RADIUS, SPACE, TOUCH, useTheme } from '@/theme';

import { Button } from './Button';
import { EmptyState } from './EmptyState';
import { Mascot, mascotForPlay, mascotForRecognition, type MascotReaction } from './Mascot';
import { Timer } from './Timer';

interface AslCaptureProps {
  visible: boolean;
  categoryText: string;
  letter: string;
  service: SignSpeakService;
  remainingSeconds: number;
  /** The player confirmed this text as their answer. */
  onAccept: (text: string) => void;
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
  | { name: 'review'; result: RecognitionResult; low: boolean }
  | { name: 'error'; message: string };

/** Longest clip sent for recognition. One word or a short fingerspelling fits easily. */
const MAX_CLIP_SECONDS = 8;
const CAN_RECORD = Platform.OS !== 'web'; // expo-camera cannot record video on web

/**
 * Records the player signing, sends the clip for recognition, and lets them
 * accept, edit or retry the recognized text. Every failure path offers typing instead.
 */
export function AslCapture(props: AslCaptureProps) {
  return (
    <Modal visible={props.visible} animationType="slide" onRequestClose={props.onClose} presentationStyle="fullScreen">
      {/* Mounted only while open, so each capture starts from a clean state. */}
      {props.visible ? <AslCaptureBody {...props} /> : null}
    </Modal>
  );
}

function AslCaptureBody({
  categoryText, letter, service, remainingSeconds, onAccept, onUseKeyboard, onClose,
  onRecognizingChange, onRecognitionOutcome,
}: AslCaptureProps) {
  const { colors, stroke } = useTheme();
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const abort = useRef<AbortController | null>(null);
  const closed = useRef(true);
  const [cameraReady, setCameraReady] = useState(false);
  const [phase, setPhase] = useState<Phase>({ name: 'ready' });
  const [draft, setDraft] = useState('');

  const notify = useRef({ onRecognizingChange, onRecognitionOutcome });
  useEffect(() => {
    notify.current = { onRecognizingChange, onRecognitionOutcome };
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

  const recognize = useCallback(
    async (uri: string) => {
      const controller = new AbortController();
      abort.current = controller;
      setPhase({ name: 'recognizing' });
      notify.current.onRecognizingChange?.(true);
      try {
        const result = await service.recognize(
          { uri },
          { signal: controller.signal, hint: `One word or short phrase starting with ${letter}. Category: ${categoryText}.` },
        );
        if (controller.signal.aborted) return;
        const low = isLowConfidence(result);
        setDraft(result.text);
        setPhase({ name: 'review', result, low });
        notify.current.onRecognizingChange?.(false);
        notify.current.onRecognitionOutcome?.(mascotForRecognition({ kind: 'recognized', lowConfidence: low }));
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
  const showCamera = CAN_RECORD && granted && (phase.name === 'ready' || phase.name === 'recording');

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
              state={mascotForPlay({ recognizing: phase.name === 'recognizing', reaction: null, remainingSeconds })}
              size={56}
              animated
            />
            <Timer remainingSeconds={remainingSeconds} compact />
          </View>

          <Text accessibilityLiveRegion="polite" style={[styles.body, { color: colors.text }]}>
            {phase.name === 'recording'
              ? 'Recording. Sign your answer, then stop.'
              : phase.name === 'recognizing'
                ? 'Recognizing your signing…'
                : phase.name === 'ready'
                  ? `Sign something that starts with ${letter}.`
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

          {phase.name === 'ready' && CAN_RECORD && granted ? (
            <Button label={cameraReady ? 'Start recording' : 'Starting camera…'} disabled={!cameraReady} onPress={startRecording} />
          ) : null}
          {phase.name === 'recording' ? (
            <Button label="Stop and recognize" variant="danger" onPress={stopRecording} hint={`Recording stops by itself after ${MAX_CLIP_SECONDS} seconds`} />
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
              onSecondary={() => onUseKeyboard('Camera access is off, so this answer switched to typing.')}
            />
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
              onAction={() => onUseKeyboard()}
            />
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

          {phase.name === 'review' ? (
            <View style={styles.block}>
              {phase.low ? (
                <View style={[styles.banner, { backgroundColor: colors.warning }]}>
                  <Text style={[styles.bannerText, { color: colors.onWarning }]}>
                    ⚠ Low confidence. Check the text, fix it, or sign again.
                  </Text>
                </View>
              ) : null}
              <Text style={[styles.label, { color: colors.textMuted }]}>Recognized text (you can edit it)</Text>
              <View style={styles.resultRow}>
                <Mascot state={mascotForRecognition({ kind: 'recognized', lowConfidence: phase.low })} size={56} animated />
              <TextInput
                value={draft}
                onChangeText={setDraft}
                autoCapitalize="words"
                autoCorrect={false}
                maxLength={60}
                accessibilityLabel="Recognized text. Edit if it is wrong."
                style={[styles.input, styles.resultInput, { color: colors.text, borderColor: phase.low ? colors.text : colors.border, borderWidth: phase.low ? stroke + 2 : stroke, backgroundColor: colors.surface }]}
              />
              </View>
              {typeof phase.result.confidence === 'number' ? (
                <Text style={[styles.sub, { color: colors.textMuted }]}>
                  Confidence: {Math.round(phase.result.confidence * 100)}%
                </Text>
              ) : null}
              <Button label="Use this answer" disabled={draft.trim() === ''} onPress={() => onAccept(draft)} />
              <Button label="Sign again" variant="secondary" onPress={() => setPhase({ name: 'ready' })} />
            </View>
          ) : null}

          {phase.name === 'error' ? (
            <EmptyState
              title="That did not work"
              message={phase.message}
              actionLabel="Try again"
              onAction={() => setPhase({ name: 'ready' })}
              secondaryLabel="Type this answer instead"
              onSecondary={() => onUseKeyboard(`${phase.message} Switched to typing.`)}
            />
          ) : null}

          {phase.name !== 'error' && !(phase.name === 'ready' && (denied || !CAN_RECORD)) ? (
            <Button
              label="Type instead"
              variant="secondary"
              onPress={() => onUseKeyboard(blocked ? 'Camera access is off, so this answer switched to typing.' : undefined)}
            />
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
  label: { fontSize: 15, fontWeight: '700' },
  block: { gap: SPACE.md },
  cameraFrame: { borderRadius: RADIUS, overflow: 'hidden', aspectRatio: 3 / 4, width: '100%', maxHeight: 380, alignSelf: 'center' },
  camera: { flex: 1 },
  recBadge: { position: 'absolute', top: SPACE.sm, left: SPACE.sm, borderRadius: 8, paddingHorizontal: SPACE.sm, paddingVertical: SPACE.xs },
  recText: { fontSize: 16, fontWeight: '800' },
  banner: { borderRadius: RADIUS, padding: SPACE.md },
  bannerText: { fontSize: 17, fontWeight: '700' },
  resultRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm },
  resultInput: { flex: 1 },
  input: { minHeight: TOUCH, borderRadius: RADIUS, paddingHorizontal: SPACE.md, fontSize: 22 },
});
