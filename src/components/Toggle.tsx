import { Pressable, StyleSheet, View } from 'react-native';

import { SPACE, TOUCH, scaled, useTheme } from '@/theme';

import { Text } from './Text';

interface ToggleProps {
  label: string;
  detail?: string;
  value: boolean;
  onChange: (value: boolean) => void;
}

/**
 * An on/off setting; a tap anywhere on the row changes it. The switch is drawn here and not the
 * system's, which has no outline and is hard to see on the hill. On and off differ by the knob's
 * side and a check mark as well as colour.
 */
export function Toggle({ label, detail, value, onChange }: ToggleProps) {
  const { colors, stroke } = useTheme();
  // textOnHill is the colour made to stand out on every part of the hill.
  const line = value ? colors.primary : colors.textOnHill;
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      accessibilityLabel={label}
      accessibilityHint={detail}
      onPress={() => onChange(!value)}
      style={styles.row}>
      <View style={styles.text}>
        <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
        {detail ? <Text style={[styles.detail, { color: colors.textOnHill }]}>{detail}</Text> : null}
      </View>
      <View
        style={[
          styles.track,
          { backgroundColor: value ? colors.primary : colors.secondary, borderColor: line, borderWidth: Math.max(2, stroke), justifyContent: value ? 'flex-end' : 'flex-start' },
        ]}>
        <View style={[styles.knob, { backgroundColor: value ? colors.onPrimary : colors.textOnHill }]}>
          {value ? <Text allowFontScaling={false} style={[styles.check, { color: colors.primary }]}>✓</Text> : null}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, minHeight: TOUCH },
  text: { flex: 1 },
  label: { fontSize: 18, fontWeight: '700' },
  detail: { fontSize: 15 },
  track: { flexDirection: 'row', alignItems: 'center', width: scaled(64), height: scaled(36), borderRadius: scaled(18), paddingHorizontal: scaled(3) },
  knob: { width: scaled(24), height: scaled(24), borderRadius: scaled(12), alignItems: 'center', justifyContent: 'center' },
  check: { fontSize: 16, lineHeight: 20, fontWeight: '900' },
});
