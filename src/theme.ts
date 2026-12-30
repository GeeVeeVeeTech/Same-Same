import { useEffect, useState, useSyncExternalStore } from 'react';
import { AccessibilityInfo, Appearance, Platform, useColorScheme } from 'react-native';

import { showsDark } from '@/appearance';
import { useGameStore } from '@/store/gameStore';

export interface Palette {
  background: string;
  surface: string;
  text: string;
  textMuted: string;
  /** Muted text that sits straight on the hill, not on a card: stronger than textMuted. */
  textOnHill: string;
  border: string;
  primary: string;
  onPrimary: string;
  success: string;
  onSuccess: string;
  warning: string;
  onWarning: string;
  danger: string;
  onDanger: string;
}

// Text/background pairs below meet WCAG AA (4.5:1); the high-contrast sets meet AAA (7:1).
const light: Palette = {
  background: '#F6F7FB', surface: '#FFFFFF', text: '#14161F', textMuted: '#4A5063', textOnHill: '#2A2E3B', border: '#8A90A3',
  primary: '#3B2FC9', onPrimary: '#FFFFFF', success: '#0B6B3A', onSuccess: '#FFFFFF',
  warning: '#FFC53D', onWarning: '#1F1600', danger: '#B3261E', onDanger: '#FFFFFF',
};
const dark: Palette = {
  background: '#101218', surface: '#1B1E28', text: '#F2F3F7', textMuted: '#B4B9C9', textOnHill: '#D5D9E4', border: '#6F768C',
  primary: '#A9A2FF', onPrimary: '#12104A', success: '#6FDC9F', onSuccess: '#00210F',
  warning: '#FFC53D', onWarning: '#1F1600', danger: '#FF8A80', onDanger: '#3B0A06',
};
const lightHigh: Palette = {
  background: '#FFFFFF', surface: '#FFFFFF', text: '#000000', textMuted: '#1A1A1A', textOnHill: '#1A1A1A', border: '#000000',
  primary: '#1B0F8F', onPrimary: '#FFFFFF', success: '#004D25', onSuccess: '#FFFFFF',
  warning: '#FFD60A', onWarning: '#000000', danger: '#8A0000', onDanger: '#FFFFFF',
};
const darkHigh: Palette = {
  background: '#000000', surface: '#000000', text: '#FFFFFF', textMuted: '#EDEDED', textOnHill: '#EDEDED', border: '#FFFFFF',
  primary: '#C9C4FF', onPrimary: '#000000', success: '#8DF5B8', onSuccess: '#000000',
  warning: '#FFD60A', onWarning: '#000000', danger: '#FFB3AB', onDanger: '#000000',
};

/**
 * How much of the background colour is laid over the hill (HillBackground). Text and
 * textOnHill keep 4.5:1, and large primary text 3:1, on every part of the picture; less wash would break that.
 */
export const HILL_WASH = { light: 0.57, dark: 0.7 };

/** Minimum touch target, in dp. Above the 44pt (iOS) and 48dp (Android) guidelines. */
export const TOUCH = 52;
export const RADIUS = 14;
export const SPACE = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };

function useSystemHighContrast(): boolean {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    let live = true;
    const query =
      Platform.OS === 'ios'
        ? AccessibilityInfo.isDarkerSystemColorsEnabled?.()
        : Platform.OS === 'android'
          ? AccessibilityInfo.isHighTextContrastEnabled?.()
          : undefined;
    query?.then((v) => live && setEnabled(Boolean(v))).catch(() => {});
    const event = Platform.OS === 'ios' ? 'darkerSystemColorsChanged' : 'highTextContrastChanged';
    const sub = Platform.OS === 'web' ? undefined : AccessibilityInfo.addEventListener(event, setEnabled);
    return () => {
      live = false;
      sub?.remove();
    };
  }, []);
  return enabled;
}

export interface Theme {
  colors: Palette;
  dark: boolean;
  highContrast: boolean;
  /** Border width for controls: thicker in high contrast. */
  stroke: number;
}

const subscribeNever = () => () => {};

/**
 * False while React renders on the server and while it hydrates that HTML in
 * the browser; true from the next render on. Always true on iOS and Android,
 * where nothing is hydrated.
 */
function useHydrated(): boolean {
  return useSyncExternalStore(subscribeNever, () => true, () => false);
}

/**
 * Gives the system's own parts of the app (alerts, the keyboard) the light or dark
 * look chosen in Settings. Used once, in the root layout. Web has nothing to set.
 */
export function useNativeAppearance(): void {
  const appearance = useGameStore((s) => s.settings.appearance);
  useEffect(() => {
    if (Platform.OS !== 'web') Appearance.setColorScheme(appearance === 'system' ? 'auto' : appearance);
  }, [appearance]);
}

export function useTheme(): Theme {
  // The server cannot know the device's colour scheme, so it renders light. The
  // browser's first render must produce the same HTML or React reports a
  // hydration mismatch. So the scheme is only read once hydration is done; a
  // device in dark mode shows light for one frame on a full page load.
  const hydrated = useHydrated();
  const scheme = useColorScheme();
  const appearance = useGameStore((s) => s.settings.appearance);
  const isDark = hydrated && showsDark(appearance, scheme);
  const systemHigh = useSystemHighContrast();
  const forcedHigh = useGameStore((s) => s.settings.highContrast);
  const highContrast = systemHigh || forcedHigh;
  const colors = highContrast ? (isDark ? darkHigh : lightHigh) : isDark ? dark : light;
  return { colors, dark: isDark, highContrast, stroke: highContrast ? 3 : 1.5 };
}
