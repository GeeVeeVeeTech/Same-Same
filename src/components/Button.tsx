import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { RADIUS, SPACE, TOUCH, scaled, useTheme } from '@/theme';

import { BoneArt } from './BoneArt';
import { Text } from './Text';

interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
  /** A plain button, for one that is not about as wide as the screen. The rest are bones. */
  small?: boolean;
  /** A thicker bone with larger text, for the one main button on a screen. */
  big?: boolean;
  /** Extra detail for screen readers. */
  hint?: string;
  style?: StyleProp<ViewStyle>;
}

/** Text on the bone, in light and dark. The bone is gold in both: 5:1 or better where text sits. */
const ON_BONE = '#12162B';
const DANGER_ON_BONE = '#7A0A0A';
/** Gray text on a disabled, faded bone. Darkest or lightest that still looks gray, so the words can be read (about 3:1). */
const DISABLED_ON_BONE = { light: '#5F5F5F', lightHigh: '#444444', dark: '#A6A6A6' };

/** Bones one above the other, each resting on the one below. Put any run of wide buttons in one. */
export function BoneStack({ children }: { children: ReactNode }) {
  return <View style={styles.stack}>{children}</View>;
}

export function Button({ small, ...props }: ButtonProps) {
  return small ? <PlainButton {...props} /> : <BoneButton {...props} />;
}

/** A button about as wide as the screen: a bone. Every bone is the same thickness, except a `big` one. */
function BoneButton({ label, onPress, variant = 'primary', disabled, big, hint, style }: Omit<ButtonProps, 'small'>) {
  const { dark, highContrast } = useTheme();
  const gray = dark ? DISABLED_ON_BONE.dark : highContrast ? DISABLED_ON_BONE.lightHigh : DISABLED_ON_BONE.light;
  const color = disabled ? gray : variant === 'danger' ? DANGER_ON_BONE : ON_BONE;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.bone, big && styles.bigBone, pressed && styles.pressed, style]}>
      <BoneArt faded={disabled} />
      <Text font="button" style={[styles.label, styles.boneLabel, big && styles.bigLabel, { color }]}>{label}</Text>
    </Pressable>
  );
}

function PlainButton({ label, onPress, variant = 'primary', disabled, hint, style }: Omit<ButtonProps, 'small' | 'big'>) {
  const { colors, stroke } = useTheme();
  const off = disabled ? colors.disabled : null;
  const bg = off ? off.background : variant === 'primary' ? colors.primary : variant === 'danger' ? colors.danger : colors.secondary;
  const fg = off ? off.text : variant === 'primary' ? colors.onPrimary : variant === 'danger' ? colors.onDanger : colors.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg, borderColor: off ? off.border : variant === 'secondary' ? colors.border : bg, borderWidth: stroke },
        pressed && styles.pressed,
        disabled && !off && styles.disabled,
        style,
      ]}>
      <Text font="button" style={[styles.label, { color: fg }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: TOUCH,
    borderRadius: RADIUS,
    paddingHorizontal: SPACE.lg,
    paddingVertical: SPACE.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stack: { alignSelf: 'stretch' },
  // The small overlap makes stacked bones share one outline where they touch.
  // The padding keeps text on the bone's shaft, inside its outline and between its knobs.
  bone: { alignSelf: 'stretch', minHeight: scaled(76), marginVertical: -1.5, paddingHorizontal: scaled(36), paddingVertical: scaled(17), alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 18, fontWeight: '700', textAlign: 'center' },
  // Baloo 2 is a tall font. This keeps two lines together on the shaft.
  boneLabel: { fontSize: 24, lineHeight: 32 },
  bigBone: { minHeight: scaled(106), paddingHorizontal: scaled(50), paddingVertical: scaled(24) },
  bigLabel: { fontSize: 38, lineHeight: 48 },
  pressed: { opacity: 0.75 },
  disabled: { opacity: 0.45 },
});
