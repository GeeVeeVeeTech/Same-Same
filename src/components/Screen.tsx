import { useHeaderHeight } from 'expo-router/react-navigation';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CONTENT_WIDTH, SPACE, useTheme } from '@/theme';

import { HillBackground } from './HillBackground';
import { Text, type TextProps } from './Text';

/** Scrolling page with safe-area padding, on Marley's hill. `headerless`: the screen has no header, so it also keeps clear of the notch. */
export function Screen({ children, scroll = true, headerless = false }: { children: ReactNode; scroll?: boolean; headerless?: boolean }) {
  const { colors } = useTheme();
  const headerHeight = useHeaderHeight();
  return (
    <SafeAreaView edges={headerless ? ['top', 'bottom', 'left', 'right'] : ['bottom', 'left', 'right']} style={[styles.screen, { backgroundColor: colors.background }]}>
      <HillBackground />
      {/* Android apps are edge-to-edge: without this the keyboard covers the text field being typed in. */}
      <KeyboardAvoidingView style={styles.screen} behavior="padding" enabled={Platform.OS === 'android'} keyboardVerticalOffset={headerHeight}>
        {scroll ? (
          <ScrollView contentContainerStyle={[styles.content, headerless && styles.tall]} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        ) : (
          <View style={[styles.content, styles.fill]}>{children}</View>
        )}
      </KeyboardAvoidingView>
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
  content: { padding: SPACE.lg, gap: SPACE.lg, width: '100%', maxWidth: CONTENT_WIDTH, alignSelf: 'center' },
  fill: { flex: 1 },
  tall: { flexGrow: 1 },
  heading: { fontSize: 24, fontWeight: '800' },
  body: { fontSize: 18, lineHeight: 26 },
});
