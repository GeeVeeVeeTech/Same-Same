import { Redirect, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { Chips } from '@/components/Chips';
import { EmptyState } from '@/components/EmptyState';
import { TIME_UP_PHRASE, letterPhrase, prefetchSigns, timerPhrase } from '@/components/Mascot';
import { RoundStartInterstitial } from '@/components/RoundStartInterstitial';
import { Body, Heading, Screen } from '@/components/Screen';
import { TIMER_OPTIONS_SECONDS, WARNING_MARKS_SECONDS, formatTime, spokenTime } from '@/game';
import { haptic } from '@/haptics';
import { useGameStore } from '@/store/gameStore';
import { RADIUS, SPACE, useTheme } from '@/theme';

export default function SetupScreen() {
  const router = useRouter();
  const { colors, stroke } = useTheme();
  const round = useGameStore((s) => s.round);
  const status = useGameStore((s) => s.status);
  const timerSeconds = useGameStore((s) => s.settings.timerSeconds);
  const updateSettings = useGameStore((s) => s.updateSettings);
  const rerollLetter = useGameStore((s) => s.rerollLetter);
  const startRound = useGameStore((s) => s.startRound);
  const roundError = useGameStore((s) => s.roundError);
  const abandonRound = useGameStore((s) => s.abandonRound);
  const [starting, setStarting] = useState(false);

  // Generate Marley's clips for this round while the player gets ready.
  useEffect(() => {
    if (!round) return;
    prefetchSigns([
      letterPhrase(round.letter),
      ...round.categories.map((c) => c.text),
      ...WARNING_MARKS_SECONDS.map(timerPhrase),
      TIME_UP_PHRASE,
    ]);
  }, [round]);

  // Opened with no round (e.g. a reload on web): go home. Later changes navigate explicitly.
  const [missingAtMount] = useState(() => (!round && !roundError) || status !== 'setup');
  if (missingAtMount) return <Redirect href="/" />;
  if (roundError) {
    return (
      <Screen>
        <EmptyState
          title="No round to play"
          message={roundError}
          actionLabel="Back to Home"
          onAction={() => {
            router.dismissTo('/');
            abandonRound();
          }}
        />
      </Screen>
    );
  }
  if (!round) return null;

  return (
    <Screen>
      <View style={[styles.letterCard, { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: stroke }]}>
        <Body muted>Your letter</Body>
        <Text accessibilityLabel={`The letter is ${round.letter}`} style={[styles.letter, { color: colors.primary }]}>
          {round.letter}
        </Text>
        <Button
          label="Roll a different letter"
          variant="secondary"
          onPress={() => {
            haptic('tap');
            rerollLetter();
          }}
        />
      </View>

      <View style={styles.section}>
        <Heading>Timer</Heading>
        <Chips
          role="radio"
          options={TIMER_OPTIONS_SECONDS.map((s) => ({ value: s, label: formatTime(s), spoken: spokenTime(s) }))}
          isSelected={(s) => s === timerSeconds}
          onPress={(s) => updateSettings({ timerSeconds: s })}
        />
      </View>

      <Body muted>
        {round.categories.length} categories are revealed when you start. Each answer must begin with {round.letter}.
      </Body>

      <Button
        label="Start round"
        onPress={() => setStarting(true)}
      />

      {starting ? (
        <RoundStartInterstitial
          letter={round.letter}
          onDone={() => {
            // The timer starts only once the interstitial is over.
            startRound();
            router.replace('/play');
          }}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  letterCard: { alignItems: 'center', gap: SPACE.sm, padding: SPACE.lg, borderRadius: RADIUS },
  letter: { fontSize: 112, fontWeight: '900', lineHeight: 124 },
  section: { gap: SPACE.sm },
});
