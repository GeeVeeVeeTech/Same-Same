import { Pressable, StyleSheet, View } from 'react-native';

import { RADIUS, SPACE, TOUCH, useTheme } from '@/theme';

import { Text } from './Text';

interface ChipsProps<T> {
  options: readonly { value: T; label: string; spoken?: string }[];
  isSelected: (value: T) => boolean;
  onPress: (value: T) => void;
  /** "radio" for pick-one, "checkbox" for pick-many. */
  role: 'radio' | 'checkbox';
  /** The chips are letter tiles, so they use the letter tile font. */
  tiles?: boolean;
}

/** A wrapping row of large toggle chips. Selected chips carry a mark as well as colour. */
export function Chips<T extends string | number>({ options, isSelected, onPress, role, tiles }: ChipsProps<T>) {
  const { colors, stroke } = useTheme();
  return (
    <View accessibilityRole={role === 'radio' ? 'radiogroup' : undefined} style={styles.wrap}>
      {options.map(({ value, label, spoken }) => {
        const selected = isSelected(value);
        return (
          <Pressable
            key={String(value)}
            accessibilityRole={role}
            accessibilityState={{ checked: selected, selected }}
            accessibilityLabel={spoken ?? label}
            onPress={() => onPress(value)}
            style={[
              styles.chip,
              { backgroundColor: selected ? colors.primary : colors.secondary, borderColor: selected ? colors.primary : colors.border, borderWidth: stroke },
            ]}>
            <Text font={tiles ? 'button' : 'text'} style={[styles.label, { color: selected ? colors.onPrimary : colors.text }]}>
              {selected ? `✓ ${label}` : label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm },
  chip: { minHeight: TOUCH, minWidth: TOUCH, paddingHorizontal: SPACE.md, borderRadius: RADIUS, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 17, fontWeight: '700' },
});
