import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View, type TextProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SPACE, useTheme } from '@/theme';

import { HillBackground } from './HillBackground';

/** Scrolling page with safe-area padding, on Marley's hill. */
export function Screen({ children, scroll = true }: { children: ReactNode; scroll?: boolean }) {
  const { colors } = useTheme();
  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} style={[styles.screen, { backgroundColor: colors.background }]}>
      <HillBackground />
      {scroll ? (
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.content, styles.fill]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

export function Heading(props: TextProps) {
  const { colors } = useTheme();
  return <Text accessibilityRole="header" {...props} style={[styles.heading, { color: colors.text }, props.style]} />;
}

export function Body(props: TextProps & { muted?: boolean }) {
  const { colors } = useTheme();
  return <Text {...props} style={[styles.body, { color: props.muted ? colors.textOnHill : colors.text }, props.style]} />;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: SPACE.lg, gap: SPACE.lg, width: '100%', maxWidth: 640, alignSelf: 'center' },
  fill: { flex: 1 },
  heading: { fontSize: 24, fontWeight: '800' },
  body: { fontSize: 18, lineHeight: 26 },
});
