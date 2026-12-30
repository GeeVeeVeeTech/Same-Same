import { Image, StyleSheet, View } from 'react-native';

import { HILL_WASH, useTheme } from '@/theme';

import { HILL } from './hillArt';

/**
 * Marley's hill, behind every screen. Put it first inside a view that fills the
 * screen and has the theme's background colour. The hill is washed with that
 * colour so text on it stays readable, and left out in high contrast.
 * Decorative: hidden from screen readers.
 */
export function HillBackground() {
  const { colors, dark, highContrast } = useTheme();
  if (highContrast) return null;
  return (
    <View
      style={[StyleSheet.absoluteFill, styles.clip]}
      pointerEvents="none"
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      <Image source={HILL} resizeMode="cover" fadeDuration={0} style={styles.picture} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.background, opacity: dark ? HILL_WASH.dark : HILL_WASH.light }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  picture: { width: '100%', height: '100%' },
});
