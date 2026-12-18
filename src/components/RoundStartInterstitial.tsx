import { useCallback, useEffect, useRef } from 'react';
import { Modal, Pressable, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { haptic } from '@/haptics';
import { SPACE, useTheme } from '@/theme';

import { Mascot, letterPhrase, useSignClip } from './Mascot';
import { SignClipPlayer } from './Mascot/SignClipPlayer';

interface RoundStartInterstitialProps {
  letter: string;
  /** Called once: when the time is up, the clip ends, or the player taps. */
  onDone: () => void;
}

/** Shown this long with no clip. */
const SHOW_MS = 2500;
/** With a clip, wait for it to finish, but never longer than this. */
const MAX_WITH_CLIP_MS = 8000;

/** Full-screen "get ready" moment before the timer starts: Marley, the letter, and its sign. */
export function RoundStartInterstitial({ letter, onDone }: RoundStartInterstitialProps) {
  const { colors } = useTheme();
  const clip = useSignClip(letterPhrase(letter));
  const hasClip = clip.status === 'ready';

  const finished = useRef(false);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  const finish = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    done.current();
  }, []);

  useEffect(() => {
    haptic('warning');
  }, []);
  useEffect(() => {
    const timer = setTimeout(finish, hasClip ? MAX_WITH_CLIP_MS : SHOW_MS);
    return () => clearTimeout(timer);
  }, [hasClip, finish]);

  return (
    <Modal visible animationType="fade" presentationStyle="fullScreen" onRequestClose={finish}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${letterPhrase(letter)}. Get ready. Double tap to skip.`}
        onPress={finish}
        style={[styles.fill, { backgroundColor: colors.background }]}>
        <SafeAreaView style={styles.content}>
          <Mascot state="alert" size={180} animated />
          <Text style={[styles.kicker, { color: colors.textMuted }]}>Your letter</Text>
          <Text style={[styles.letter, { color: colors.primary }]}>{letter}</Text>
          {hasClip ? (
            <SignClipPlayer uri={clip.source.uri} label={letterPhrase(letter)} width={120} height={160} onEnd={finish} />
          ) : null}
          <Text style={[styles.skip, { color: colors.textMuted }]}>Tap to skip</Text>
        </SafeAreaView>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: SPACE.md, padding: SPACE.lg },
  kicker: { fontSize: 20, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1 },
  letter: { fontSize: 168, fontWeight: '900', lineHeight: 180 },
  skip: { fontSize: 16, fontWeight: '600' },
});
