/** How far through the round it is: 0 at the start, 1 when time is up. */
export function boneProgress(totalSeconds: number, remainingSeconds: number): number {
  if (totalSeconds <= 0) return 1;
  return Math.min(1, Math.max(0, 1 - remainingSeconds / totalSeconds));
}
