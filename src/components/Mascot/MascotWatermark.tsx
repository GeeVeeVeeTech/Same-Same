import { Image, StyleSheet, View, type ImageSourcePropType } from 'react-native';

import { useTheme } from '@/theme';

import { MASCOT_SILHOUETTE } from './mascotImages';

/**
 * A faint Marley silhouette for the bottom corner of Home and Results.
 * It takes its own space at the end of the page instead of floating, so it can
 * never sit behind text. Decorative: hidden from screen readers.
 */
export function MascotWatermark({ size = 120, image = MASCOT_SILHOUETTE }: { size?: number; image?: ImageSourcePropType | null }) {
  const { colors } = useTheme();
  if (!image) return null;
  return (
    <View
      style={styles.corner}
      pointerEvents="none"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      <Image
        source={image}
        resizeMode="contain"
        style={{ width: size, height: size, opacity: 0.06, tintColor: colors.text }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  corner: { alignItems: 'flex-end' },
});
