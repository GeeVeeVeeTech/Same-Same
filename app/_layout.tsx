import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { AuthProvider } from '@/auth';
import { Opening } from '@/opening/Opening';
import { RoundEnd } from '@/opening/RoundEnd';
import { useTheme } from '@/theme';

export default function RootLayout() {
  const { colors, dark } = useTheme();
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
            <Stack.Screen name="setup" options={{ title: 'Round setup' }} />
            <Stack.Screen name="play" options={{ title: 'Play', headerBackVisible: false, gestureEnabled: false }} />
            <Stack.Screen name="results" options={{ title: 'Results', headerBackVisible: false, gestureEnabled: false }} />
            <Stack.Screen name="daily" options={{ title: 'Daily Letter' }} />
            <Stack.Screen name="multiplayer" options={{ title: 'Multiplayer' }} />
            <Stack.Screen name="pass" options={{ title: 'Pass and play' }} />
            <Stack.Screen name="match" options={{ title: 'Match' }} />
            <Stack.Screen name="leaderboard" options={{ title: 'Leaderboard' }} />
            <Stack.Screen name="settings" options={{ title: 'Settings' }} />
            <Stack.Screen name="about" options={{ title: 'About' }} />
            <Stack.Screen name="account" options={{ title: 'Account' }} />
            <Stack.Screen name="hints" options={{ title: 'Hints' }} />
            <Stack.Screen name="learn" options={{ title: 'Learn to play' }} />
            <Stack.Screen name="auth/callback" options={{ title: 'Signing in' }} />
          </Stack>
        </RoundEnd>
      </Opening>
    </AuthProvider>
  );
}
