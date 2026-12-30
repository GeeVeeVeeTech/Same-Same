import { Redirect, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { useAuth } from '@/auth';
import { BoneStack, Button } from '@/components/Button';
import { Mascot, mascotForScore } from '@/components/Mascot';
import { DailyAnswerList } from '@/components/DailyAnswerList';
import { Body, Heading, Screen } from '@/components/Screen';
import { SignInPrompt } from '@/components/SignInPrompt';
import { Text } from '@/components/Text';
import { rankText } from '@/daily/text';
import { answerSource, liveStreak } from '@/game';
import { dailyAnswersFrom, submitDaily } from '@/services/daily';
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
  const status = useGameStore((s) => s.status);

  const mode = useGameStore((s) => s.mode);
  const dailyScored = useGameStore((s) => s.dailyScored);
  const submission = useGameStore((s) => s.dailySubmission);
  const setDailySubmission = useGameStore((s) => s.setDailySubmission);
  const answerSheet = useGameStore((s) => s.answers);
  const answerLog = useGameStore((s) => s.answerLog);
  const auth = useAuth();
  const refreshProfile = auth.refreshProfile;

  // A scored Daily Letter round is sent once; the server works out the score.
  // The store remembers that it was sent, so coming back to this screen does not send it again.
  const daily = mode === 'daily';
  const shouldSend = daily && dailyScored && auth.status === 'signed-in' && status === 'finished';
  useEffect(() => {
    if (!shouldSend || submission !== null) return;
    const state = useGameStore.getState();
    if (state.dailySubmission !== null || !state.round || !state.dailyDate) return;
    const { round: played, dailyDate: date } = state;
    setDailySubmission({ state: 'sending' });
    void submitDaily(date, dailyAnswersFrom(played, state.answers, state.answerLog)).then((sent) => {
      // Ignore the reply if the player has moved on to another round.
      if (useGameStore.getState().round !== played) return;
      setDailySubmission(sent.ok ? { state: 'done', outcome: sent.data } : { state: 'failed', code: sent.code, message: sent.message });
      // A scored play earns a hint: read the new balance.
      if (sent.ok && (sent.data.hintsEarned ?? 0) > 0) void refreshProfile();
    });
  }, [shouldSend, submission, setDailySubmission, refreshProfile]);

  const [missingAtMount] = useState(() => !round || !result);
  if (missingAtMount) return <Redirect href="/" />;
  if (!round || !result) return null;

  const timeUp = finishReason === 'time-up';
  const max = round.categories.length;
  const outcome = submission?.state === 'done' ? submission.outcome : null;
  const bestStreak = liveStreak(answerLog, round, answerSheet).max;
  const goHome = () => {
    router.dismissTo('/');
    abandonRound();
  };

  if (daily && shouldSend) {
    // Refused for good: sending again would get the same answer.
    const settled = submission?.state === 'failed' && (submission.code === 'already_played' || submission.code === 'day_closed');
    return (
      <Screen>
        <View
          accessible
          accessibilityRole="alert"
          style={[styles.banner, { backgroundColor: timeUp ? colors.danger : colors.primary }]}>
          <Text font="banner" style={[styles.bannerText, { color: timeUp ? colors.onDanger : colors.onPrimary }]}>
            {timeUp ? "⏱ Time's up!" : 'Daily Letter finished'}
          </Text>
        </View>

        {outcome ? (
          <>
            <View style={styles.hero}>
              <Mascot state={mascotForScore(outcome.answers.filter((a) => a.accepted).length, max)} size={200} animated />
            </View>
            <View
              accessible
              accessibilityLabel={`Score: ${outcome.score} points, letter ${round.letter}. ${rankText(outcome.rank ?? outcome.players, outcome.players)} so far.`}
              style={[styles.scoreCard, { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: stroke }]}>
              <Text style={[styles.score, { color: colors.text }]}>{outcome.score}</Text>
              <Text style={[styles.scoreLabel, { color: colors.textMuted }]}>
                Letter {round.letter}
                {outcome.rank !== null ? ` · ${rankText(outcome.rank, outcome.players)} so far` : ''}
              </Text>
            </View>
            <Body muted>
              This score is provisional. Answers are worth more the fewer players share them, so it can change as more people
              play. It settles when the day ends (UTC).
            </Body>
            {outcome.streakMax >= 2 ? (
              <Body>🤟 Best sign streak: {outcome.streakMax} in a row.</Body>
            ) : null}
            {(outcome.hintsEarned ?? 0) > 0 ? (
              <Body>
                You earned {outcome.hintsEarned === 1 ? '1 hint' : `${outcome.hintsEarned} hints`} for playing today. Hints fill in an answer
                in classic rounds.
              </Body>
            ) : null}
            <Heading>Your answers</Heading>
            <DailyAnswerList round={round} answers={outcome.answers} players={outcome.players} />
          </>
        ) : submission?.state === 'failed' ? (
          <View style={styles.list}>
            <Body accessibilityRole="alert">
              {submission.code === 'already_played'
                ? 'You had already played today, so this round does not change your score.'
                : submission.code === 'day_closed'
                  ? 'That day ended before your answers arrived, so this round was not scored.'
                  : `Your answers were not sent: ${submission.message}`}
            </Body>
            {!settled ? <Button label="Send again" onPress={() => setDailySubmission(null)} /> : null}
          </View>
        ) : (
          <View style={styles.list}>
            <ActivityIndicator accessibilityLabel="Sending your answers" color={colors.text} />
            <Body style={styles.centerText}>Sending your answers…</Body>
          </View>
        )}

        <BoneStack>
          {outcome || settled ? <Button label="Leaderboard" onPress={() => router.push('/leaderboard')} /> : null}
          <Button label="Home" variant="secondary" onPress={goHome} />
        </BoneStack>
      </Screen>
    );
  }

  return (
    <Screen>
      {/* Round end is announced visually: a full-width banner, then Marley's reaction to the score. */}
      <View
        accessible
        accessibilityRole="alert"
        style={[styles.banner, { backgroundColor: timeUp ? colors.danger : colors.primary }]}>
        <Text font="banner" style={[styles.bannerText, { color: timeUp ? colors.onDanger : colors.onPrimary }]}>
          {timeUp ? "⏱ Time's up!" : 'Round finished'}
        </Text>
      </View>

      <View style={styles.hero}>
        <Mascot state={mascotForScore(result.total, max)} size={200} animated />
      </View>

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

      {bestStreak >= 2 ? <Body>🤟 Best sign streak: {bestStreak} in a row.</Body> : null}

      <Heading>Your answers</Heading>
      <View style={styles.list}>
        {round.categories.map((category, i) => {
          const scored = result.answers[i];
          const valid = scored.status === 'valid';
          const hinted = valid && answerSource(answerLog, category.id) === 'hint';
          const detail = valid ? (hinted ? '+1 · hint' : '+1') : scored.status === 'empty' ? 'No answer' : scored.status === 'not-a-word' ? 'Not a word we know' : `Does not start with ${round.letter}`;
          return (
            <View
              key={category.id}
              accessible
              accessibilityLabel={`${category.text}: ${scored.answer || 'no answer'}. ${valid ? (hinted ? 'One point, from a hint' : 'One point') : detail}.`}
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

      {daily ? (
        <>
          <Body muted>
            {auth.status === 'loading'
              ? 'Checking your account…'
              : 'This Daily Letter round was unscored, so it is not on the leaderboard. Above is one point for each answer that starts with the letter.'}
          </Body>
          {auth.status === 'signed-out' ? <SignInPrompt feature="A leaderboard score" /> : null}
        </>
      ) : null}
      <BoneStack>
        {!daily ? (
          <Button
            label="Play again"
            onPress={() => {
              prepareRound();
              router.replace('/setup');
            }}
          />
        ) : auth.status === 'signed-in' ? (
          <Button label="Leaderboard" onPress={() => router.push('/leaderboard')} />
        ) : null}
        <Button label="Home" variant="secondary" onPress={goHome} />
      </BoneStack>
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
  centerText: { textAlign: 'center' },
  item: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, borderRadius: RADIUS, padding: SPACE.md },
  mark: { fontSize: 26, fontWeight: '900', width: 28, textAlign: 'center' },
  itemText: { flex: 1 },
  category: { fontSize: 15, fontWeight: '600' },
  answer: { fontSize: 20, fontWeight: '700' },
  detail: { fontSize: 15, fontWeight: '700', maxWidth: 120, textAlign: 'right' },
});
