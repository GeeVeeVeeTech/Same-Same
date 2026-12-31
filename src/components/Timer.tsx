import { StyleSheet, View } from 'react-native';

import { formatTime, spokenTime, timerPhase } from '@/game';
import { RADIUS, SPACE, scaled, useTheme } from '@/theme';

import { Text } from './Text';

interface TimerProps {
  remainingSeconds: number;
  compact?: boolean;
  /** The clock is stopped (the player is signing an answer). */
  paused?: boolean;
}

/**
 * Countdown display. Urgency is shown three ways, none of them audio:
 * colour, a text label ("Hurry", "Last seconds"), and a thicker border.
 */
export function Timer({ remainingSeconds, compact, paused }: TimerProps) {
  const { colors, stroke } = useTheme();
  const phase = timerPhase(remainingSeconds);
  const bg =
    phase === 'critical' || phase === 'done' ? colors.danger : phase === 'warning' ? colors.warning : colors.panel;
  const fg =
    phase === 'critical' || phase === 'done' ? colors.onDanger : phase === 'warning' ? colors.onWarning : colors.text;
  const label = paused
    ? '❚❚ Paused'
    : phase === 'done' ? "Time's up" : phase === 'critical' ? 'Last seconds' : phase === 'warning' ? 'Hurry' : 'Time left';

  return (
    <View
      accessible
      accessibilityRole="timer"
      accessibilityLabel={`${label}: ${spokenTime(remainingSeconds)}`}
      style={[
        styles.box,
        compact && styles.compact,
        { backgroundColor: bg, borderColor: phase === 'normal' ? colors.border : fg, borderWidth: phase === 'normal' ? stroke : stroke + 2 },
      ]}>
      <Text style={[styles.label, { color: fg }]}>{label}</Text>
      <Text style={[styles.time, compact && styles.timeCompact, { color: fg }]}>{formatTime(remainingSeconds)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: RADIUS, paddingHorizontal: SPACE.lg, paddingVertical: SPACE.sm, alignItems: 'center', minWidth: scaled(116) },
  compact: { minWidth: scaled(96), paddingHorizontal: SPACE.md, paddingVertical: SPACE.xs },
  label: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  time: { fontSize: 34, fontWeight: '800', fontVariant: ['tabular-nums'] },
  timeCompact: { fontSize: 26 },
});
