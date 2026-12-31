import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { MarleyLine } from '@/opening/MarleyLine';
import { LINES } from '@/opening/lines';
import { SPACE, scaled, useTheme } from '@/theme';

import { mascotForScore } from './Mascot';
import { Text } from './Text';

/** Results: Marley signs "Congratulations!" for a good score and "Nice try!" for any other. A tap plays it again. */
export function ScoreMarley({ total, max }: { total: number; max: number }) {
  const { colors } = useTheme();
  // A new key starts her signing again.
  const [play, setPlay] = useState(0);
  const line = mascotForScore(total, max) === 'success' ? 'congrats' : 'niceTry';
  const words = LINES[line].text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Marley signs: ${words}`}
      accessibilityHint="Plays it again"
      onPress={() => setPlay((n) => n + 1)}
      style={styles.box}>
      {/* Taps go to the button, not to the web view she is drawn in. */}
      <View pointerEvents="none" style={styles.marley}>
        <MarleyLine key={play} line={line} style={styles.marley} />
      </View>
      <Text font="banner" style={[styles.words, { color: colors.text }]}>{words}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: { alignSelf: 'stretch', gap: SPACE.xs },
  marley: { height: scaled(280) },
  words: { fontSize: 26, textAlign: 'center' },
});
