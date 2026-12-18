import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { Mascot, MascotWatermark, ROUND_OVER_PHRASE, SignPanel, TIME_UP_PHRASE, mascotForScore } from '@/components/Mascot';
import { Heading, Screen } from '@/components/Screen';
import { useGameStore } from '@/store/gameStore';
import { RADIUS, SPACE, useTheme } from '@/theme';

export default function ResultsScreen() {
  const router = useRouter();
  const { colors, stroke } = useTheme();
  const round = useGameStore((s) => s.round);
  const result = useGameStore((s) => s.result);
  const finishReason = useGameStore((s) => s.finishReason);
  const prepareRound = useGameStore((s) => s.prepareRound);
  const abandonRound = useGameStore((s) => s.abandonRound);

  const [missingAtMount] = useState(() => !round || !result);
  if (missingAtMount) return <Redirect href="/" />;
  if (!round || !result) return null;

  const timeUp = finishReason === 'time-up';
  const max = round.categories.length;
  const phrase = timeUp ? TIME_UP_PHRASE : ROUND_OVER_PHRASE;

  return (
    <Screen>
      {/* Round end is announced visually: a full-width banner plus Marley signing it. */}
      <View
        accessible
        accessibilityRole="alert"
        style={[styles.banner, { backgroundColor: timeUp ? colors.danger : colors.primary }]}>
        <Text style={[styles.bannerText, { color: timeUp ? colors.onDanger : colors.onPrimary }]}>
          {timeUp ? "⏱ Time's up!" : 'Round finished'}
        </Text>
      </View>

      <View style={styles.hero}>
        <Mascot state={mascotForScore(result.total, max)} size={200} animated />
      </View>
      <SignPanel signText={phrase} caption={`${phrase} You scored ${result.total} of ${max}.`} />

      <View
        accessible
        accessibilityLabel={`Score: ${result.total} out of ${max}, letter ${round.letter}`}
        style={[styles.scoreCard, { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: stroke }]}>
        <Text style={[styles.score, { color: colors.text }]}>
          {result.total}
          <Text style={[styles.scoreMax, { color: colors.textMuted }]}> / {max}</Text>
        </Text>
        <Text style={[styles.scoreLabel, { color: colors.textMuted }]}>Letter {round.letter}</Text>
      </View>

      <Heading>Your answers</Heading>
      <View style={styles.list}>
        {round.categories.map((category, i) => {
          const scored = result.answers[i];
          const valid = scored.status === 'valid';
          const detail = valid ? '+1' : scored.status === 'empty' ? 'No answer' : `Does not start with ${round.letter}`;
          return (
            <View
              key={category.id}
              accessible
              accessibilityLabel={`${category.text}: ${scored.answer || 'no answer'}. ${valid ? 'One point' : detail}.`}
              style={[styles.item, { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: stroke }]}>
              <Text style={[styles.mark, { color: valid ? colors.success : colors.danger }]}>{valid ? '✓' : '✗'}</Text>
              <View style={styles.itemText}>
                <Text style={[styles.category, { color: colors.textMuted }]}>{category.text}</Text>
                <Text style={[styles.answer, { color: colors.text }]}>{scored.answer || '—'}</Text>
              </View>
              <Text style={[styles.detail, { color: valid ? colors.success : colors.danger }]}>{detail}</Text>
            </View>
          );
        })}
      </View>

      <Button
        label="Play again"
        onPress={() => {
          prepareRound();
          router.replace('/setup');
        }}
      />
      <Button
        label="Home"
        variant="secondary"
        onPress={() => {
          router.dismissTo('/');
          abandonRound();
        }}
      />
      <MascotWatermark />
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center' },
  banner: { borderRadius: RADIUS, padding: SPACE.lg, alignItems: 'center' },
  bannerText: { fontSize: 30, fontWeight: '900' },
  scoreCard: { borderRadius: RADIUS, padding: SPACE.lg, alignItems: 'center' },
  score: { fontSize: 64, fontWeight: '900' },
  scoreMax: { fontSize: 32, fontWeight: '700' },
  scoreLabel: { fontSize: 18, fontWeight: '700' },
  list: { gap: SPACE.sm },
  item: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, borderRadius: RADIUS, padding: SPACE.md },
  mark: { fontSize: 26, fontWeight: '900', width: 28, textAlign: 'center' },
  itemText: { flex: 1 },
  category: { fontSize: 15, fontWeight: '600' },
  answer: { fontSize: 20, fontWeight: '700' },
  detail: { fontSize: 15, fontWeight: '700', maxWidth: 120, textAlign: 'right' },
});
