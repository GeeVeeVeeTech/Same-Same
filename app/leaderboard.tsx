import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { useAuth } from '@/auth';
import { Chips } from '@/components/Chips';
import { EmptyState } from '@/components/EmptyState';
import { Body, Heading, Screen } from '@/components/Screen';
import { SignInPrompt } from '@/components/SignInPrompt';
import { Text } from '@/components/Text';
import { longDate, rankText } from '@/daily/text';
import { useDailyLeaderboard } from '@/daily/useDailyLeaderboard';
import type { LeaderboardDay } from '@/services/daily';
import { RADIUS, SPACE, useTheme } from '@/theme';

const DAYS: readonly { value: LeaderboardDay; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
];

/** Daily Letter leaderboard: today so far, and yesterday's final standings. */
export default function LeaderboardScreen() {
  const { colors, stroke } = useTheme();
  const auth = useAuth();
  const [day, setDay] = useState<LeaderboardDay>('today');
  const board = useDailyLeaderboard(day, auth.status === 'signed-in');

  if (auth.status === 'unconfigured') {
    return (
      <Screen>
        <Heading>Leaderboard</Heading>
        <Body>Sign-in is not set up in this build, so there is no leaderboard.</Body>
      </Screen>
    );
  }
  if (auth.status === 'signed-out') {
    return (
      <Screen>
        <SignInPrompt feature="The leaderboard" />
      </Screen>
    );
  }

  const data = board.result?.ok ? board.result.data : null;
  const row = (entry: { rank: number; name: string; score: number; me: boolean }, key: string) => (
    <View
      key={key}
      accessible
      accessibilityLabel={`Rank ${entry.rank}: ${entry.me ? 'you' : entry.name}, ${entry.score} points`}
      style={[
        styles.row,
        { backgroundColor: colors.surface, borderColor: entry.me ? colors.primary : colors.border, borderWidth: entry.me ? Math.max(stroke, 3) : stroke },
      ]}>
      <Text style={[styles.rank, { color: colors.textMuted }]}>{entry.rank}</Text>
      <Text numberOfLines={1} style={[styles.name, { color: colors.text }]}>
        {entry.name}
        {entry.me ? ' (you)' : ''}
      </Text>
      <Text style={[styles.score, { color: colors.text }]}>{entry.score}</Text>
    </View>
  );

  return (
    <Screen>
      <Chips options={DAYS} isSelected={(value) => value === day} onPress={setDay} role="radio" />
      {board.loading || auth.status === 'loading' ? (
        <ActivityIndicator accessibilityLabel="Loading the leaderboard" color={colors.text} />
      ) : board.result && !board.result.ok ? (
        <EmptyState message={board.result.message} actionLabel="Try again" onAction={board.reload} />
      ) : data ? (
        <>
          <View style={styles.header}>
            <Heading>{longDate(data.date)}</Heading>
            <Body muted>
              {data.final
                ? 'Final standings.'
                : day === 'today'
                  ? 'Scores so far. They change as more people play, and settle when the day ends (UTC).'
                  : 'The day has just ended. Final standings are a few minutes away.'}
            </Body>
            {data.me ? (
              <Body>
                You: {data.me.score} points, {rankText(data.me.rank, data.players)}.
              </Body>
            ) : (
              <Body muted>{day === 'today' ? 'You have not played today.' : 'You did not play that day.'}</Body>
            )}
          </View>
          {data.top.length === 0 ? <Body>Nobody has played yet.</Body> : <View style={styles.list}>{data.top.map((e, i) => row(e, `${i}`))}</View>}
          {data.me && !data.top.some((e) => e.me) ? (
            <View style={styles.list}>
              <Body muted>Your place</Body>
              {row({ rank: data.me.rank, name: auth.profile?.displayName ?? 'You', score: data.me.score, me: true }, 'me')}
            </View>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { gap: SPACE.xs },
  list: { gap: SPACE.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, borderRadius: RADIUS, padding: SPACE.md },
  rank: { fontSize: 20, fontWeight: '900', minWidth: 36, textAlign: 'center' },
  name: { flex: 1, fontSize: 18, fontWeight: '700' },
  score: { fontSize: 22, fontWeight: '900' },
});
