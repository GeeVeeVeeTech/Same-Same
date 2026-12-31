import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import type { ReactElement } from 'react';
import { Platform } from 'react-native';

import { AuthProvider } from '@/auth';
import { HeaderBack, HeaderForfeit, HeaderLeaveResults } from '@/components/HeaderBack';
import { FONT_FILES } from '@/fontFiles';
import { useMatchNotifications } from '@/hooks/useMatchNotifications';
import { fontFor } from '@/fonts';
import { Opening } from '@/opening/Opening';
import { useGameStore } from '@/store/gameStore';
import { UI_SCALE, scaled, useNativeAppearance, useTheme } from '@/theme';

// The splash screen stays up until the fonts are ready, so text does not change font on screen.
// Then Opening hides it, once Marley's scene is loaded.
void SplashScreen.preventAutoHideAsync();

/** The header title is the system's own text, so a tablet's larger size is set here. iOS's is 17 on a phone, Android's 20. */
const TABLET_TITLE = UI_SCALE === 1 ? null : { fontSize: scaled(Platform.OS === 'ios' ? 17 : 20) };

const back = headerLeft(<HeaderBack />);
const forfeit = headerLeft(<HeaderForfeit />);
const leaveResults = headerLeft(<HeaderLeaveResults />);

/**
 * Options for a button of our own on the left of the header. iOS 26 puts a glass pill behind header
 * buttons, and only the iOS-only item list can turn it off. Android and web use headerLeft.
 */
function headerLeft(element: ReactElement) {
  return {
    headerLeft: () => element,
    unstable_headerLeftItems: () => [{ type: 'custom' as const, element, hidesSharedBackground: true }],
  };
}

export default function RootLayout() {
  const { colors, dark } = useTheme();
  useNativeAppearance();
  useMatchNotifications();
  const easyRead = useGameStore((s) => s.settings.easyReadFont);
  const [loaded, error] = useFonts(FONT_FILES);
  // If a font cannot be loaded, the app opens with the system font. Web does not wait.
  const ready = loaded || error !== null || Platform.OS === 'web';
  if (!ready) return null;
  return (
    <AuthProvider>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Opening>
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: colors.panel },
            headerTintColor: colors.text,
            headerTitleStyle: { fontFamily: fontFor('banner', easyRead), fontWeight: 'normal', ...TABLET_TITLE },
            contentStyle: { backgroundColor: colors.background },
          }}>
          <Stack.Screen name="index" options={{ title: 'Same-Same', headerShown: false }} />
          <Stack.Screen name="setup" options={{ title: 'Round setup', ...back }} />
          <Stack.Screen name="play" options={{ title: 'Play', ...forfeit, headerBackVisible: false, gestureEnabled: false }} />
          <Stack.Screen name="results" options={{ title: 'Results', ...leaveResults, headerBackVisible: false, gestureEnabled: false }} />
          <Stack.Screen name="daily" options={{ title: 'Daily Letter', ...back }} />
          <Stack.Screen name="multiplayer" options={{ title: 'Multiplayer', ...back }} />
          <Stack.Screen name="pass" options={{ title: 'Pass and play', ...back }} />
          <Stack.Screen name="match" options={{ title: 'Match', ...back }} />
          <Stack.Screen name="leaderboard" options={{ title: 'Leaderboard', ...back }} />
          <Stack.Screen name="settings" options={{ title: 'Settings', ...back }} />
          <Stack.Screen name="game-settings" options={{ title: 'Game Settings', ...back }} />
          <Stack.Screen name="about" options={{ title: 'About', ...back }} />
          <Stack.Screen name="account" options={{ title: 'Account', ...back }} />
          <Stack.Screen name="hints" options={{ title: 'Hints', ...back }} />
          <Stack.Screen name="learn" options={{ title: 'How to play', ...back }} />
          <Stack.Screen name="auth/callback" options={{ title: 'Signing in' }} />
        </Stack>
      </Opening>
    </AuthProvider>
  );
}
