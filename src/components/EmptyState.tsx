import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { SPACE, useTheme } from '@/theme';

import { BoneStack, Button } from './Button';
import { Mascot } from './Mascot';
import { Text } from './Text';

interface EmptyStateProps {
  title?: string;
  message: string;
  actionLabel: string;
  onAction: () => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
  /** More wide buttons, stacked under these. */
  children?: ReactNode;
}

/** Shared empty / error state: sleepy Marley, a message, and a way forward. */
export function EmptyState({ title, message, actionLabel, onAction, secondaryLabel, onSecondary, children }: EmptyStateProps) {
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
      <BoneStack>
        <Button label={actionLabel} onPress={onAction} />
        {secondaryLabel && onSecondary ? (
          <Button label={secondaryLabel} variant="secondary" onPress={onSecondary} />
        ) : null}
        {children}
      </BoneStack>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', gap: SPACE.md, paddingVertical: SPACE.lg },
  title: { fontSize: 22, fontWeight: '800', textAlign: 'center' },
  message: { fontSize: 18, lineHeight: 26, textAlign: 'center' },
});
