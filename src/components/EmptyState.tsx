import { StyleSheet, Text, View } from 'react-native';

import { SPACE, useTheme } from '@/theme';

import { Button } from './Button';
import { Mascot } from './Mascot';

interface EmptyStateProps {
  title?: string;
  message: string;
  actionLabel: string;
  onAction: () => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
}

/** Shared empty / error state: sleepy Marley, a message, and a way forward. */
export function EmptyState({ title, message, actionLabel, onAction, secondaryLabel, onSecondary }: EmptyStateProps) {
  const { colors } = useTheme();
  return (
    <View style={styles.box}>
      <Mascot state="sleepy" size={120} />
      {title ? (
        <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
          {title}
        </Text>
      ) : null}
      <Text accessibilityRole="alert" style={[styles.message, { color: colors.text }]}>
        {message}
      </Text>
      <Button label={actionLabel} onPress={onAction} style={styles.button} />
      {secondaryLabel && onSecondary ? (
        <Button label={secondaryLabel} variant="secondary" onPress={onSecondary} style={styles.button} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', gap: SPACE.md, paddingVertical: SPACE.lg },
  title: { fontSize: 22, fontWeight: '800', textAlign: 'center' },
  message: { fontSize: 18, lineHeight: 26, textAlign: 'center' },
  button: { alignSelf: 'stretch' },
});
