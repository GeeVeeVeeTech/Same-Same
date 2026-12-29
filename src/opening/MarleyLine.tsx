import { useCallback } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { LINES } from './lines';
import MarleyLineScene from './MarleyLineScene';

export type MarleyLineId = keyof typeof LINES;

interface MarleyLineProps {
  line: MarleyLineId;
  /** Called once she has signed the line and sat back down. */
  onDone?: () => void;
  /** Give it a size. Marley is about 0.7 times as wide as she is tall. */
  style?: StyleProp<ViewStyle>;
}

/** Just Marley, no background, signing one of her game lines: `<MarleyLine line="good" style={{ height: 320 }} />` */
export function MarleyLine({ line, onDone, style }: MarleyLineProps) {
  const done = useCallback(async () => onDone?.(), [onDone]);
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`Marley signs: ${LINES[line].text}`} style={style}>
      <MarleyLineScene line={line} onDone={done} dom={{ scrollEnabled: false, style: styles.clear }} />
    </View>
  );
}

const styles = StyleSheet.create({
  clear: { flex: 1, backgroundColor: 'transparent' },
});
