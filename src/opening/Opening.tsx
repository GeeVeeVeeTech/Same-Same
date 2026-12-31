import { usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { Component, createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Animated, { FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { haptic } from '@/haptics';
import { useGameStore } from '@/store/gameStore';

import OpeningScene from './OpeningScene';

/** The splash screen stays at least this long before the opening, so it does not just flash by. The app loads behind it. */
const SPLASH_MS = 1000;
/** The splash screen goes after this long even if the scene has not said it is loaded. */
const SPLASH_MAX_MS = 4000;
const startedAt = Date.now();

/** If the scene cannot be drawn, go straight to the main menu. */
class Fallback extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** `shown`: the app was opened at Home, so the opening played this launch. `open`: it is still covering the app. */
const OpeningContext = createContext({ shown: false, open: false });

/** Where the opening is, for screens that wait for it (the sign-in offer on Home). */
export function useOpening(): { shown: boolean; open: boolean } {
  return useContext(OpeningContext);
}

/**
 * Shown over the app each time it is opened at Home: Marley walks down her hill, waves hello and
 * signs "Ready to play?". Her Let’s go! button uncovers the main menu. Links to other screens skip it.
 */
export function Opening({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const easyRead = useGameStore((s) => s.settings.easyReadFont);
  const [shown] = useState(pathname === '/');
  const [open, setOpen] = useState(shown);
  const state = useMemo(() => ({ shown, open }), [shown, open]);
  // The scene needs a browser or a web view, so on web it is left out of the server's HTML.
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setMounted(true), 0);
    return () => clearTimeout(timer);
  }, []);

  // The scene loads, paused, behind the splash screen. Both waits count from the app's start. Web has no splash screen.
  const [loaded, setLoaded] = useState(false);
  const [revealed, setRevealed] = useState(Platform.OS === 'web');
  useEffect(() => {
    if (revealed) return;
    const until = open ? (loaded ? SPLASH_MS : SPLASH_MAX_MS) : 0;
    const timer = setTimeout(() => {
      SplashScreen.hide();
      setRevealed(true);
    }, Math.max(0, startedAt + until - Date.now()));
    return () => clearTimeout(timer);
  }, [revealed, open, loaded]);
  const onReady = useCallback(async () => setLoaded(true), []);

  const close = useCallback(() => setOpen(false), []);
  const onPlay = useCallback(async () => {
    haptic('tap');
    setOpen(false);
  }, []);

  return (
    <View style={styles.fill}>
      <View
        style={styles.fill}
        aria-hidden={open}
        accessibilityElementsHidden={open}
        importantForAccessibility={open ? 'no-hide-descendants' : 'auto'}>
        <OpeningContext.Provider value={state}>{children}</OpeningContext.Provider>
      </View>
      {open ? (
        <Animated.View exiting={FadeOut.duration(300)} style={styles.cover}>
          {mounted ? (
            <Fallback onError={close}>
              <OpeningScene
                top={insets.top}
                bottom={insets.bottom}
                onPlay={onPlay}
                paused={!revealed}
                onReady={onReady}
                easyRead={easyRead}
                dom={{ scrollEnabled: false, contentInsetAdjustmentBehavior: 'never', style: styles.fill }}
              />
            </Fallback>
          ) : null}
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  cover: { ...StyleSheet.absoluteFill, backgroundColor: '#8fbfdc' },
});
