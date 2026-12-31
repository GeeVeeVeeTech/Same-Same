import { useEffect, useState, useSyncExternalStore } from 'react';
import { AccessibilityInfo, Appearance, Dimensions, Platform, useColorScheme } from 'react-native';

import { showsDark } from '@/appearance';
import { useGameStore } from '@/store/gameStore';

export interface Palette {
  /** The screen, and the box an answer is typed in. */
  background: string;
  /** Cards, such as a category in play. */
  surface: string;
  /** The header, the timer box and the How to play caption. */
  panel: string;
  /** Secondary buttons and options that are not selected. */
  secondary: string;
  /** Border, cursor and selection of the text box in use. Null: no change on focus. */
  focus: string | null;
  /** Buttons that cannot be pressed. Null: the button is faded instead. */
  disabled: { background: string; text: string; border: string } | null;
  text: string;
  textMuted: string;
  /** Muted text that sits straight on the hill, not on a card. */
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
  panel: '#FFFFFF', secondary: '#FFFFFF', focus: null, disabled: null,
  background: '#F6F7FB', surface: '#FFFFFF', text: '#14161F', textMuted: '#4A5063', textOnHill: '#2A2E3B', border: '#8A90A3',
  primary: '#3B2FC9', onPrimary: '#FFFFFF', success: '#0B6B3A', onSuccess: '#FFFFFF',
  warning: '#FFC53D', onWarning: '#1F1600', danger: '#B3261E', onDanger: '#FFFFFF',
};
const dark: Palette = {
  background: '#0D1022', surface: '#171C36', panel: '#12162B', secondary: '#1D2340',
  text: '#FFFFFF', textMuted: '#AEB6D6', textOnHill: '#AEB6D6', border: '#7A83A6',
  // Gold. Never put white on it.
  primary: '#F7C95C', onPrimary: '#12162B', focus: '#F7C95C',
  disabled: { background: '#171C36', text: '#8F98BD', border: '#4A5278' },
  success: '#6FDC9F', onSuccess: '#00210F',
  warning: '#FFC53D', onWarning: '#1F1600', danger: '#FF8A80', onDanger: '#3B0A06',
};
const lightHigh: Palette = {
  panel: '#FFFFFF', secondary: '#FFFFFF', focus: null, disabled: null,
  background: '#FFFFFF', surface: '#FFFFFF', text: '#000000', textMuted: '#1A1A1A', textOnHill: '#1A1A1A', border: '#000000',
  primary: '#1B0F8F', onPrimary: '#FFFFFF', success: '#004D25', onSuccess: '#FFFFFF',
  warning: '#FFD60A', onWarning: '#000000', danger: '#8A0000', onDanger: '#FFFFFF',
};
const darkHigh: Palette = {
  panel: '#000000', secondary: '#000000', focus: null, disabled: null,
  background: '#000000', surface: '#000000', text: '#FFFFFF', textMuted: '#EDEDED', textOnHill: '#EDEDED', border: '#FFFFFF',
  primary: '#C9C4FF', onPrimary: '#000000', success: '#8DF5B8', onSuccess: '#000000',
  warning: '#FFD60A', onWarning: '#000000', danger: '#FFB3AB', onDanger: '#000000',
};

/**
 * How much of the background colour is laid over the hill (HillBackground). Text and
 * textOnHill keep 4.5:1, and large primary text 3:1, on every part of the picture; less wash would break that.
 */
export const HILL_WASH = { light: 0.57, dark: 0.77 };

/** A screen whose short side is at least this many dp is a tablet. */
const TABLET_SHORT_SIDE = 600;

/**
 * How much larger than on a phone everything is drawn: 1 on phones, up to 1.5 on the largest tablets.
 * Read once, when the app starts. Web stays at 1 unless EXPO_PUBLIC_UI_SCALE is set, which is how
 * the tablet screenshots for the stores are taken in a browser.
 */
function uiScale(): number {
  const limit = (n: number) => Math.min(1.5, Math.max(1, Math.round(n * 100) / 100));
  if (Platform.OS === 'web') return limit(Number(process.env.EXPO_PUBLIC_UI_SCALE) || 1);
  const { width, height } = Dimensions.get('window');
  const short = Math.min(width, height);
  return short >= TABLET_SHORT_SIDE ? limit(short / 700) : 1;
}

export const UI_SCALE = uiScale();

/** A size in dp, made larger on a tablet. Fonts in Text and TextInput are scaled for you. */
export function scaled(size: number): number {
  return UI_SCALE === 1 ? size : Math.round(size * UI_SCALE);
}

/** Minimum touch target, in dp. Above the 44pt (iOS) and 48dp (Android) guidelines. */
export const TOUCH = scaled(52);
export const RADIUS = scaled(14);
export const SPACE = { xs: scaled(4), sm: scaled(8), md: scaled(12), lg: scaled(16), xl: scaled(24), xxl: scaled(32) };
/** The widest a column of content gets. Wider screens centre it. */
export const CONTENT_WIDTH = scaled(640);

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
