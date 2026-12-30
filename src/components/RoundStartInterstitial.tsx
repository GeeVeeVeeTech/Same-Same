import { useCallback, useEffect, useRef } from 'react';
import { Modal, Pressable, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { haptic } from '@/haptics';
import { SPACE, useTheme } from '@/theme';

import { HillBackground } from './HillBackground';
import { Mascot, letterPhrase } from './Mascot';
import { Text } from './Text';

interface RoundStartInterstitialProps {
  letter: string;
  /** Called once: when the time is up or the player taps. */
  onDone: () => void;
}

const SHOW_MS = 2500;

/** Full-screen "get ready" moment before the timer starts: Marley and the letter. */
export function RoundStartInterstitial({ letter, onDone }: RoundStartInterstitialProps) {
  const { colors } = useTheme();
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
    const timer = setTimeout(finish, SHOW_MS);
    return () => clearTimeout(timer);
  }, [finish]);

  return (
    <Modal visible animationType="fade" presentationStyle="fullScreen" onRequestClose={finish}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${letterPhrase(letter)}. Get ready. Double tap to skip.`}
        onPress={finish}
        style={[styles.fill, { backgroundColor: colors.background }]}>
        <HillBackground />
        <SafeAreaView style={styles.content}>
          <Mascot state="alert" size={180} animated />
          <Text style={[styles.kicker, { color: colors.textOnHill }]}>Your letter</Text>
          <Text font="button" style={[styles.letter, { color: colors.primary }]}>{letter}</Text>
          <Text style={[styles.skip, { color: colors.textOnHill }]}>Tap to skip</Text>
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
