/** The player's choice in Settings: always light, always dark, or whatever the device is set to. */
export type Appearance = 'system' | 'light' | 'dark';

/** Whether to show the dark theme. `system` is the device's own scheme. */
export function showsDark(appearance: Appearance, system: string | null | undefined): boolean {
  return appearance === 'system' ? system === 'dark' : appearance === 'dark';
}
