import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { AuthProvider } from '@/auth';
import { HeaderBack, HeaderForfeit, HeaderLeaveResults } from '@/components/HeaderBack';
import { FONT_FILES } from '@/fontFiles';
import { useMatchNotifications } from '@/hooks/useMatchNotifications';
import { fontFor } from '@/fonts';
import { Opening } from '@/opening/Opening';
import { RoundEnd } from '@/opening/RoundEnd';
import { useGameStore } from '@/store/gameStore';
import { useNativeAppearance, useTheme } from '@/theme';

// The splash screen stays up until the fonts are ready, so text does not change font on screen.
void SplashScreen.preventAutoHideAsync();

// Game Settings keeps the phone's own back button.
const back = () => <HeaderBack />;
const forfeit = () => <HeaderForfeit />;
const leaveResults = () => <HeaderLeaveResults />;

export default function RootLayout() {
  const { colors, dark } = useTheme();
  useNativeAppearance();
  useMatchNotifications();
  const easyRead = useGameStore((s) => s.settings.easyReadFont);
  const [loaded, error] = useFonts(FONT_FILES);
  // If a font cannot be loaded, the app opens with the system font. Web does not wait.
  const ready = loaded || error !== null || Platform.OS === 'web';
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);
  if (!ready) return null;
  return (
    <AuthProvider>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Opening>
        <RoundEnd>
          <Stack
            screenOptions={{
              headerStyle: { backgroundColor: colors.panel },
              headerTintColor: colors.text,
              headerTitleStyle: { fontFamily: fontFor('banner', easyRead), fontWeight: 'normal' },
              contentStyle: { backgroundColor: colors.background },
            }}>
            <Stack.Screen name="index" options={{ title: 'Same-Same', headerShown: false }} />
            <Stack.Screen name="setup" options={{ title: 'Round setup', headerLeft: back }} />
            <Stack.Screen name="play" options={{ title: 'Play', headerLeft: forfeit, headerBackVisible: false, gestureEnabled: false }} />
            <Stack.Screen name="results" options={{ title: 'Results', headerLeft: leaveResults, headerBackVisible: false, gestureEnabled: false }} />
            <Stack.Screen name="daily" options={{ title: 'Daily Letter', headerLeft: back }} />
            <Stack.Screen name="multiplayer" options={{ title: 'Multiplayer', headerLeft: back }} />
            <Stack.Screen name="pass" options={{ title: 'Pass and play', headerLeft: back }} />
            <Stack.Screen name="match" options={{ title: 'Match', headerLeft: back }} />
            <Stack.Screen name="leaderboard" options={{ title: 'Leaderboard', headerLeft: back }} />
            <Stack.Screen name="settings" options={{ title: 'Settings', headerLeft: back }} />
            <Stack.Screen name="game-settings" options={{ title: 'Game Settings' }} />
            <Stack.Screen name="about" options={{ title: 'About', headerLeft: back }} />
            <Stack.Screen name="account" options={{ title: 'Account', headerLeft: back }} />
            <Stack.Screen name="hints" options={{ title: 'Hints', headerLeft: back }} />
            <Stack.Screen name="learn" options={{ title: 'How to play', headerLeft: back }} />
            <Stack.Screen name="auth/callback" options={{ title: 'Signing in' }} />
          </Stack>
        </RoundEnd>
      </Opening>
    </AuthProvider>
  );
}
