import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { AuthProvider } from '@/auth';
import { HeaderBack, HeaderForfeit, HeaderLeaveResults } from '@/components/HeaderBack';
import { Opening } from '@/opening/Opening';
import { RoundEnd } from '@/opening/RoundEnd';
import { useNativeAppearance, useTheme } from '@/theme';

// Account, Settings and About keep the phone's own back button.
const back = () => <HeaderBack />;
const forfeit = () => <HeaderForfeit />;
const leaveResults = () => <HeaderLeaveResults />;

export default function RootLayout() {
  const { colors, dark } = useTheme();
  useNativeAppearance();
  return (
    <AuthProvider>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Opening>
        <RoundEnd>
          <Stack
            screenOptions={{
              headerStyle: { backgroundColor: colors.surface },
              headerTintColor: colors.text,
              headerTitleStyle: { fontWeight: '800' },
              contentStyle: { backgroundColor: colors.background },
            }}>
            <Stack.Screen name="index" options={{ title: 'Same-Same' }} />
            <Stack.Screen name="setup" options={{ title: 'Round setup', headerLeft: back }} />
            <Stack.Screen name="play" options={{ title: 'Play', headerLeft: forfeit, headerBackVisible: false, gestureEnabled: false }} />
            <Stack.Screen name="results" options={{ title: 'Results', headerLeft: leaveResults, headerBackVisible: false, gestureEnabled: false }} />
            <Stack.Screen name="daily" options={{ title: 'Daily Letter', headerLeft: back }} />
            <Stack.Screen name="leaderboard" options={{ title: 'Leaderboard', headerLeft: back }} />
            <Stack.Screen name="settings" options={{ title: 'Settings' }} />
            <Stack.Screen name="about" options={{ title: 'About' }} />
            <Stack.Screen name="account" options={{ title: 'Account' }} />
            <Stack.Screen name="hints" options={{ title: 'Hints', headerLeft: back }} />
            <Stack.Screen name="learn" options={{ title: 'Learn to play', headerLeft: back }} />
            <Stack.Screen name="auth/callback" options={{ title: 'Signing in' }} />
          </Stack>
        </RoundEnd>
      </Opening>
    </AuthProvider>
  );
}
