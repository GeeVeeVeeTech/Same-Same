import { useEffect, useRef } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { MarleyLine } from '@/opening/MarleyLine';
import { RADIUS, SPACE, scaled, useTheme } from '@/theme';

import { Text } from './Text';

/** Her signing takes about 3 seconds. If it has not finished by now it could not be drawn, so go on. */
const GIVE_UP_MS = 8000;

/**
 * A pop-up over the game when time runs out: Marley signs "Time's up!". It closes by itself, or
 * with a tap. `onDone` is called once, however it ends.
 */
export function TimesUpModal({ onDone }: { onDone: () => void }) {
  const { colors, stroke } = useTheme();
  const done = useRef(false);
  const finish = () => {
    if (done.current) return;
    done.current = true;
    onDone();
  };
  const latest = useRef(finish);
  useEffect(() => {
    latest.current = finish;
  });
  useEffect(() => {
    const timer = setTimeout(() => latest.current(), GIVE_UP_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <Modal visible transparent animationType="fade" onRequestClose={finish}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Time’s up! Marley signs it."
        accessibilityHint="Goes on now"
        accessibilityViewIsModal
        onPress={finish}
        style={styles.backdrop}>
        {/* Taps go to the button, not to the web view she is drawn in. */}
        <View pointerEvents="none" style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: stroke }]}>
          <Text font="banner" style={[styles.title, { color: colors.text }]}>⏱ Time’s up!</Text>
          <MarleyLine line="time" onDone={finish} style={styles.marley} />
        </View>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', padding: SPACE.lg, backgroundColor: 'rgba(0, 0, 0, 0.55)' },
  card: { alignSelf: 'center', alignItems: 'center', width: '100%', maxWidth: scaled(400), borderRadius: RADIUS, padding: SPACE.lg, gap: SPACE.md },
  title: { fontSize: 34, textAlign: 'center' },
  marley: { alignSelf: 'stretch', height: scaled(300) },
});
