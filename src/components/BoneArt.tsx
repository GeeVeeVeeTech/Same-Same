import { Image, StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme';

/** Width to height of each end picture. Printed by scripts/make-bone.py, which makes the pictures. */
const END_RATIO = 147 / 240;

/**
 * The bone behind a wide button. Fills its parent: the ends keep their shape and
 * the middle stretches, so it fits any width and any number of lines.
 */
export function BoneArt({ faded }: { faded?: boolean }) {
  const { dark } = useTheme();
  return (
    <View style={[StyleSheet.absoluteFill, styles.row, faded && (dark ? styles.fadedDark : styles.faded)]} pointerEvents="none">
      <View style={styles.end}>
        <Image source={require('../../assets/buttons/bone-left.png')} resizeMode="stretch" fadeDuration={0} style={styles.picture} />
      </View>
      <View style={styles.middle}>
        <Image source={require('../../assets/buttons/bone-middle.png')} resizeMode="stretch" fadeDuration={0} style={styles.picture} />
      </View>
      <View style={styles.end}>
        <Image source={require('../../assets/buttons/bone-right.png')} resizeMode="stretch" fadeDuration={0} style={styles.picture} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  end: { height: '100%', aspectRatio: END_RATIO },
  // Laps over the ends by a hair so no gap shows between the pictures.
  middle: { flex: 1, height: '100%', marginHorizontal: -0.5 },
  picture: { width: '100%', height: '100%' },
  faded: { opacity: 0.4 },
  // Fainter in the dark, so gray text on it can be read.
  fadedDark: { opacity: 0.25 },
});
