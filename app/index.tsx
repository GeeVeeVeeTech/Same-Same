import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/auth';
import { Button } from '@/components/Button';
import { Mascot, MascotWatermark, MENU_MARLEY, MENU_SILHOUETTE } from '@/components/Mascot';
import { Body, Screen } from '@/components/Screen';
import { formatTime } from '@/game';
import { useLearnGate } from '@/learn/useLearnGate';
import { useGameStore } from '@/store/gameStore';
import { SPACE, useTheme } from '@/theme';

export default function HomeScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const timerSeconds = useGameStore((s) => s.settings.timerSeconds);
  const categoryCount = useGameStore((s) => s.settings.categoryCount);
  const prepareRound = useGameStore((s) => s.prepareRound);
  const auth = useAuth();

  // First run: open Learn to play once. Finishing or skipping it records that, so it
  // does not open again; `opened` covers the moment before that is saved.
  const learn = useLearnGate();
  const opened = useRef(false);
  useEffect(() => {
    if (learn !== 'offer' || opened.current) return;
    opened.current = true;
    router.push('/learn');
  }, [learn, router]);

  return (
    <Screen>
      <View style={styles.hero}>
        <Mascot state="idle" image={MENU_MARLEY} size={220} animated />
        <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>Same-Same</Text>
        <Body style={styles.center}>
          One letter. {categoryCount} categories. {formatTime(timerSeconds)} on the clock. Type or sign your answers.
        </Body>
      </View>
      <Button
        label="Play"
        onPress={() => {
          prepareRound();
          router.push('/setup');
        }}
      />
      <Button label="Daily Letter" variant="secondary" hint="One letter a day, the same for everyone" onPress={() => router.push('/daily')} />
      <Button label="Multiplayer" variant="secondary" hint="Pass and play on this phone, or a match against other players" onPress={() => router.push('/multiplayer')} />
      {auth.status !== 'unconfigured' ? (
        <Button
          label={auth.status === 'signed-in' ? (auth.profile ? `Account: ${auth.profile.displayName}` : 'Account') : 'Sign in'}
          variant="secondary"
          onPress={() => router.push('/account')}
        />
      ) : null}
      <Button label="Settings" variant="secondary" onPress={() => router.push('/settings')} />
      <Button label="About" variant="secondary" onPress={() => router.push('/about')} />
      <MascotWatermark image={MENU_SILHOUETTE} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', gap: SPACE.md, paddingVertical: SPACE.xl },
  title: { fontSize: 44, fontWeight: '900' },
  center: { textAlign: 'center' },
});
