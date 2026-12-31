import { StyleSheet, View } from 'react-native';

import type { Category } from '@/game';
import { answerOutcome, placeText, pointsLabel, winnerText, type ResultPlayer } from '@/multiplayer/text';
import { RADIUS, SPACE, scaled, useTheme } from '@/theme';

import { Mascot } from './Mascot';
import { Heading } from './Screen';
import { Text } from './Text';

interface MatchResultsProps {
  letter: string;
  categories: readonly Category[];
  /** In turn or seat order. */
  players: readonly ResultPlayer[];
}

/**
 * Results of a multiplayer round (pass and play or a turn-based match): who
 * won, every score, and every answer side by side so shared answers are easy
 * to see. Each outcome has a mark and words, never colour alone.
 */
export function MatchResults({ letter, categories, players }: MatchResultsProps) {
  const { colors, stroke } = useTheme();
  const ranked = [...players].sort((a, b) => a.rank - b.rank);
  const ranks = players.map((p) => p.rank);
  const card = { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: stroke };

  return (
    <View style={styles.all}>
      <View style={styles.hero}>
        <Mascot state="success" size={120} />
        <Text accessibilityRole="header" style={[styles.winner, { color: colors.text }]}>
          {winnerText(players)}
        </Text>
        <Text style={[styles.sub, { color: colors.textOnHill }]}>Letter {letter}</Text>
      </View>

      <View style={[styles.card, card]}>
        {ranked.map((p) => (
          <View
            key={p.key}
            accessible
            accessibilityLabel={`${placeText(p.rank, ranks)}: ${p.me ? 'you' : p.name}, ${pointsLabel(p.score)}${p.forfeit ? ', did not play in time' : ''}`}
            style={styles.rankRow}>
            <Text style={[styles.place, { color: colors.textMuted }]}>{placeText(p.rank, ranks)}</Text>
            <View style={styles.rankName}>
              <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
                {p.name}
                {p.me ? ' (you)' : ''}
              </Text>
              {p.forfeit ? <Text style={[styles.note, { color: colors.textMuted }]}>Did not play in time</Text> : null}
            </View>
            <Text style={[styles.score, { color: colors.text }]}>{p.score}</Text>
          </View>
        ))}
      </View>

      <Heading>Answers</Heading>
      {categories.map((category, i) => (
        <View key={category.id} style={[styles.card, card]}>
          <Text accessibilityRole="header" style={[styles.category, { color: colors.text }]}>
            {i + 1}. {category.text}
          </Text>
          {players.map((p) => {
            const answer = p.answers[i];
            if (!answer) return null;
            const outcome = answerOutcome(answer.status, answer.sharedWith, answer.repeated);
            const good = answer.status === 'unique';
            return (
              <View
                key={p.key}
                accessible
                accessibilityLabel={`${p.me ? 'You' : p.name}: ${answer.text || 'no answer'}. ${outcome.text}`}
                style={styles.answerRow}>
                <Text style={[styles.mark, { color: good ? colors.success : answer.status === 'duplicate' ? colors.textMuted : colors.danger }]}>
                  {outcome.mark}
                </Text>
                <View style={styles.answerText}>
                  <Text style={[styles.who, { color: colors.textMuted }]} numberOfLines={1}>
                    {p.name}
                    {p.me ? ' (you)' : ''}
                  </Text>
                  <Text style={[styles.answer, { color: colors.text }]}>{answer.text || '—'}</Text>
                </View>
                <Text style={[styles.outcome, { color: good ? colors.success : colors.textMuted }]}>{outcome.text}</Text>
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  all: { gap: SPACE.lg },
  hero: { alignItems: 'center', gap: SPACE.xs },
  winner: { fontSize: 32, fontWeight: '900', textAlign: 'center' },
  sub: { fontSize: 18, fontWeight: '700' },
  card: { borderRadius: RADIUS, padding: SPACE.md, gap: SPACE.md },
  rankRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md },
  place: { fontSize: 16, fontWeight: '800', width: 92 },
  rankName: { flex: 1 },
  name: { fontSize: 20, fontWeight: '800' },
  note: { fontSize: 15 },
  score: { fontSize: 32, fontWeight: '900' },
  category: { fontSize: 19, fontWeight: '700' },
  answerRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm },
  mark: { fontSize: 22, fontWeight: '900', width: 24, textAlign: 'center' },
  answerText: { flex: 1 },
  who: { fontSize: 15, fontWeight: '700' },
  answer: { fontSize: 19, fontWeight: '600' },
  outcome: { fontSize: 15, fontWeight: '800', maxWidth: scaled(140), textAlign: 'right' },
});
