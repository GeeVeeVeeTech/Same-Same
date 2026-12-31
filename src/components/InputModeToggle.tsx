import { Pressable, StyleSheet, View } from 'react-native';

import type { InputMode } from '@/game';
import { RADIUS, TOUCH, scaled, useTheme } from '@/theme';

import { Text } from './Text';

interface InputModeToggleProps {
  value: InputMode;
  onChange: (mode: InputMode) => void;
  /** Named in the screen reader label, e.g. the category. */
  context?: string;
}

const OPTIONS: { mode: InputMode; label: string; spoken: string }[] = [
  { mode: 'keyboard', label: 'Type', spoken: 'Type the answer' },
  { mode: 'asl', label: 'Sign', spoken: 'Sign the answer with the camera' },
];

export function InputModeToggle({ value, onChange, context }: InputModeToggleProps) {
  const { colors, stroke } = useTheme();
  return (
    <View accessibilityRole="radiogroup" style={[styles.group, { borderColor: colors.border, borderWidth: stroke }]}>
      {OPTIONS.map(({ mode, label, spoken }) => {
        const selected = mode === value;
        return (
          <Pressable
            key={mode}
            accessibilityRole="radio"
            accessibilityState={{ selected, checked: selected }}
            accessibilityLabel={context ? `${spoken}, ${context}` : spoken}
            onPress={() => onChange(mode)}
            style={[styles.option, { backgroundColor: selected ? colors.primary : colors.secondary }]}>
            <Text style={[styles.label, { color: selected ? colors.onPrimary : colors.text }]}>
              {selected ? `● ${label}` : label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { flexDirection: 'row', borderRadius: RADIUS, overflow: 'hidden', alignSelf: 'flex-start' },
  option: { minHeight: TOUCH, minWidth: scaled(84), paddingHorizontal: scaled(14), alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 16, fontWeight: '700' },
});
