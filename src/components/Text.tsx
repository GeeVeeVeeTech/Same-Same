import type { ComponentProps } from 'react';
import { Text as NativeText, TextInput as NativeTextInput, StyleSheet } from 'react-native';

import { fontFor, type FontRole } from '@/fonts';
import { useGameStore } from '@/store/gameStore';

export type TextProps = ComponentProps<typeof NativeText> & {
  /** Which of the design kit's fonts to use. Default: `text`. */
  font?: FontRole;
};

/**
 * Text in the design kit's fonts. Use this instead of React Native's Text.
 *
 * Each font file is one weight, so the style's fontWeight picks the file and is then
 * cleared: left in, the system would thicken the font again or fall back to its own.
 */
export function Text({ font = 'text', style, ...props }: TextProps) {
  const easyRead = useGameStore((s) => s.settings.easyReadFont);
  const fontFamily = fontFor(font, easyRead, StyleSheet.flatten(style)?.fontWeight);
  return <NativeText {...props} style={[style, { fontFamily, fontWeight: 'normal' }]} />;
}

/** TextInput in the same font as Text. */
export function TextInput({ style, ...props }: ComponentProps<typeof NativeTextInput>) {
  const easyRead = useGameStore((s) => s.settings.easyReadFont);
  const fontFamily = fontFor('text', easyRead, StyleSheet.flatten(style)?.fontWeight);
  return <NativeTextInput {...props} style={[style, { fontFamily, fontWeight: 'normal' }]} />;
}
