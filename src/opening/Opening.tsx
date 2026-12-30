import { usePathname } from 'expo-router';
import { Component, useCallback, useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { haptic } from '@/haptics';
import { useGameStore } from '@/store/gameStore';

import OpeningScene from './OpeningScene';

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

/**
 * Shown over the app each time it is opened at Home: Marley walks down her hill, waves hello and
 * signs "Ready to play?". Her Let’s go! button uncovers the main menu. Links to other screens skip it.
 */
export function Opening({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const easyRead = useGameStore((s) => s.settings.easyReadFont);
  const [open, setOpen] = useState(pathname === '/');
  // The scene needs a browser or a web view, so on web it is left out of the server's HTML.
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setMounted(true), 0);
    return () => clearTimeout(timer);
  }, []);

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
        {children}
      </View>
      {open ? (
        <Animated.View exiting={FadeOut.duration(300)} style={styles.cover}>
          {mounted ? (
            <Fallback onError={close}>
              <OpeningScene
                top={insets.top}
                bottom={insets.bottom}
                onPlay={onPlay}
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
