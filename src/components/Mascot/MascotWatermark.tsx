import { Image, StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme';

import { MASCOT_SILHOUETTE } from './mascotImages';

/**
 * A faint Marley silhouette for the bottom corner of Home and Results.
 * It takes its own space at the end of the page instead of floating, so it can
 * never sit behind text. Decorative: hidden from screen readers.
 */
export function MascotWatermark({ size = 120 }: { size?: number }) {
  const { colors } = useTheme();
  if (!MASCOT_SILHOUETTE) return null;
  return (
    <View
      style={styles.corner}
      pointerEvents="none"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      <Image
        source={MASCOT_SILHOUETTE}
        resizeMode="contain"
        style={{ width: size, height: size, opacity: 0.06, tintColor: colors.text }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  corner: { alignItems: 'flex-end' },
});
