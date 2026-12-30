import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { useAuth } from '@/auth';
import { BoneStack, Button } from '@/components/Button';
import { Mascot } from '@/components/Mascot';
import { Body, Heading, Screen } from '@/components/Screen';
import { SignInPrompt } from '@/components/SignInPrompt';
import { Text } from '@/components/Text';
import { longDate, rankText } from '@/daily/text';
import { useDailyLeaderboard } from '@/daily/useDailyLeaderboard';
import { CATEGORY_BANK } from '@/data/categoryBank';
import { DAILY_CATEGORY_COUNT, DAILY_TIMER_SECONDS, dailyRound, formatTime, utcDate } from '@/game';
import { useGameStore } from '@/store/gameStore';
import { RADIUS, SPACE, useTheme } from '@/theme';

/**
 * The Daily Letter: one letter and one set of categories a day, the same for
 * everyone. One play a day counts; after that, or without an account, a play is unscored.
 */
export default function DailyScreen() {
  const router = useRouter();
  const { colors, stroke } = useTheme();
  const auth = useAuth();
  const startDaily = useGameStore((s) => s.startDaily);
  const signedIn = auth.status === 'signed-in';
  const board = useDailyLeaderboard('today', signedIn);

  const play = (scored: boolean) => {
    // The day is read when play starts, so a screen left open overnight deals today's round.
    const date = utcDate(Date.now());
    startDaily(dailyRound(date, CATEGORY_BANK), date, scored);
    router.push('/play');
  };

  const mine = board.result?.ok ? board.result.data.me : null;
  const players = board.result?.ok ? board.result.data.players : 0;
  const [today] = useState(() => longDate(utcDate(Date.now())));

  return (
    <Screen>
      <View style={styles.hero}>
        <Mascot state="idle" size={140} />
        <Heading>Daily Letter</Heading>
        <Body muted>{today} (UTC)</Body>
        <Body style={styles.center}>
          Everyone gets the same letter and the same {DAILY_CATEGORY_COUNT} categories, with {formatTime(DAILY_TIMER_SECONDS)} on
          the clock. The fewer players who share your answer, the more it scores. Answers signed on the first try build a streak:
          ×1.5 from the 3rd in a row, ×2 from the 5th.
        </Body>
      </View>

      {auth.status === 'loading' || board.loading ? (
        <ActivityIndicator accessibilityLabel="Loading today's letter" color={colors.text} />
      ) : !signedIn ? (
        <>
          <Button label="Play unscored" onPress={() => play(false)} hint="Plays today's letter without a leaderboard score" />
          {auth.status === 'signed-out' ? <SignInPrompt feature="A leaderboard score" /> : null}
        </>
      ) : mine ? (
        <>
          <View
            accessible
            style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: stroke }]}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>You have played today</Text>
            <Text style={[styles.score, { color: colors.text }]}>{mine.score}</Text>
            <Body muted>{rankText(mine.rank, players)} so far. Scores settle when the day ends.</Body>
          </View>
          <BoneStack>
            <Button label="Leaderboard" onPress={() => router.push('/leaderboard')} />
            <Button label="Play again, unscored" variant="secondary" onPress={() => play(false)} hint="Your score for today stays as it is" />
          </BoneStack>
        </>
      ) : (
        <>
          {board.result && !board.result.ok ? (
            <Body accessibilityRole="alert">
              Could not check whether you have played today: {board.result.message} You can still play; only your first play of the
              day counts.
            </Body>
          ) : (
            <Body>One play a day counts. Your score is sent when the round ends.</Body>
          )}
          <BoneStack>
            <Button label="Play today's letter" onPress={() => play(true)} />
            {board.result && !board.result.ok ? <Button label="Check again" variant="secondary" onPress={board.reload} /> : null}
            <Button label="Leaderboard" variant="secondary" onPress={() => router.push('/leaderboard')} />
          </BoneStack>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', gap: SPACE.sm },
  center: { textAlign: 'center' },
  card: { borderRadius: RADIUS, padding: SPACE.lg, alignItems: 'center', gap: SPACE.xs },
  cardTitle: { fontSize: 18, fontWeight: '700' },
  score: { fontSize: 56, fontWeight: '900' },
});
