import { StyleSheet, View } from 'react-native';

import { answerDetail, pointsText } from '@/daily/text';
import { checkSheet, type DailyScoredAnswer, type Round } from '@/game';
import { RADIUS, SPACE, useTheme } from '@/theme';

import { Text } from './Text';

/** A player's Daily Letter answers with the points each earned, as the server scored them. */
export function DailyAnswerList({ round, answers, players }: { round: Round; answers: DailyScoredAnswer[]; players: number }) {
  const { colors, stroke } = useTheme();
  const byCategory = new Map(answers.map((a) => [a.categoryId, a]));
  // The server says whether an answer counted. Why not is worked out here, for the wording.
  const checked = checkSheet(round, Object.fromEntries(answers.map((a) => [a.categoryId, a.text])));
  return (
    <View style={styles.list}>
      {round.categories.map((category, i) => {
        const scored = byCategory.get(category.id);
        const ok = scored?.accepted === true;
        const detail = scored ? answerDetail(scored, players, round.letter, checked[i].status) : 'No answer';
        const points = ok && scored ? `+${pointsText(scored.points)}` : '0';
        return (
          <View
            key={category.id}
            accessible
            accessibilityLabel={`${category.text}: ${scored?.text || 'no answer'}. ${points} points. ${detail}.`}
            style={[styles.item, { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: stroke }]}>
            <Text style={[styles.mark, { color: ok ? colors.success : colors.danger }]}>{ok ? '✓' : '✗'}</Text>
            <View style={styles.itemText}>
              <Text style={[styles.category, { color: colors.textMuted }]}>{category.text}</Text>
              <Text style={[styles.answer, { color: colors.text }]}>{scored?.text || '—'}</Text>
              <Text style={[styles.category, { color: colors.textMuted }]}>{detail}</Text>
            </View>
            <Text style={[styles.points, { color: ok ? colors.success : colors.danger }]}>{points}</Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: SPACE.sm },
  item: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, borderRadius: RADIUS, padding: SPACE.md },
  mark: { fontSize: 26, fontWeight: '900', width: 28, textAlign: 'center' },
  itemText: { flex: 1 },
  category: { fontSize: 15, fontWeight: '600' },
  answer: { fontSize: 20, fontWeight: '700' },
  points: { fontSize: 22, fontWeight: '900', minWidth: 44, textAlign: 'right' },
});
