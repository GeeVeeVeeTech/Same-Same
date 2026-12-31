import type { ComponentProps } from 'react';
import { Text as NativeText, TextInput as NativeTextInput, StyleSheet, type StyleProp, type TextStyle } from 'react-native';

import { fontFor, type FontRole } from '@/fonts';
import { useGameStore } from '@/store/gameStore';
import { UI_SCALE, scaled } from '@/theme';

export type TextProps = ComponentProps<typeof NativeText> & {
  /** Which of the design kit's fonts to use. Default: `text`. */
  font?: FontRole;
};

/**
 * The style's font size and line height, larger on a tablet. Text with no size of its own is
 * left alone: inside another Text it takes that one's size.
 */
function tabletSize(style: StyleProp<TextStyle>): TextStyle | null {
  if (UI_SCALE === 1) return null;
  const { fontSize, lineHeight } = StyleSheet.flatten(style) ?? {};
  if (fontSize === undefined && lineHeight === undefined) return null;
  return {
    ...(fontSize === undefined ? null : { fontSize: scaled(fontSize) }),
    ...(lineHeight === undefined ? null : { lineHeight: scaled(lineHeight) }),
  };
}

/**
 * Text in the design kit's fonts. Use this instead of React Native's Text.
 *
 * Each font file is one weight, so the style's fontWeight picks the file and is then
 * cleared: left in, the system would thicken the font again or fall back to its own.
 */
export function Text({ font = 'text', style, ...props }: TextProps) {
  const easyRead = useGameStore((s) => s.settings.easyReadFont);
  const fontFamily = fontFor(font, easyRead, StyleSheet.flatten(style)?.fontWeight);
  return <NativeText {...props} style={[style, tabletSize(style), { fontFamily, fontWeight: 'normal' }]} />;
}

/** TextInput in the same font as Text. */
export function TextInput({ style, ...props }: ComponentProps<typeof NativeTextInput>) {
  const easyRead = useGameStore((s) => s.settings.easyReadFont);
  const fontFamily = fontFor('text', easyRead, StyleSheet.flatten(style)?.fontWeight);
  return <NativeTextInput {...props} style={[style, tabletSize(style), { fontFamily, fontWeight: 'normal' }]} />;
}
