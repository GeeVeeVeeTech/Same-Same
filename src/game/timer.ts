export type TimerPhase = 'normal' | 'warning' | 'critical' | 'done';

/** Seconds-remaining marks that trigger a visual + haptic warning. */
export const WARNING_MARKS_SECONDS: readonly number[] = [60, 30, 10];
export const WARNING_PHASE_SECONDS = 30;
export const CRITICAL_PHASE_SECONDS = 10;

/** Whole seconds left, derived from wall-clock time so backgrounding can't stall it. */
export function secondsRemaining(endsAtMs: number, nowMs: number): number {
  return Math.max(0, Math.ceil((endsAtMs - nowMs) / 1000));
}

export function timerPhase(remainingSeconds: number): TimerPhase {
  if (remainingSeconds <= 0) return 'done';
  if (remainingSeconds <= CRITICAL_PHASE_SECONDS) return 'critical';
  if (remainingSeconds <= WARNING_PHASE_SECONDS) return 'warning';
  return 'normal';
}

/**
 * The warning mark crossed between two ticks, if any. Returns the smallest
 * mark crossed, so a long gap between ticks still yields the most urgent one.
 */
export function crossedWarningMark(
  previousSeconds: number,
  currentSeconds: number,
  marks: readonly number[] = WARNING_MARKS_SECONDS,
): number | null {
  const crossed = marks.filter((m) => previousSeconds > m && currentSeconds <= m && currentSeconds > 0);
  return crossed.length ? Math.min(...crossed) : null;
}

/** 185 -> "3:05" */
export function formatTime(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** 185 -> "3 minutes 5 seconds", for screen readers. */
export function spokenTime(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(s / 60);
  const rest = s % 60;
  const parts: string[] = [];
  if (m > 0) parts.push(`${m} ${m === 1 ? 'minute' : 'minutes'}`);
  if (rest > 0 || m === 0) parts.push(`${rest} ${rest === 1 ? 'second' : 'seconds'}`);
  return parts.join(' ');
}
