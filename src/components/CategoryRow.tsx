import { memo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { checkAnswer, type Category, type InputMode, type SheetStatus } from '@/game';
import { RADIUS, SPACE, TOUCH, useTheme } from '@/theme';

import { Button } from './Button';
import { InputModeToggle } from './InputModeToggle';
import { Text, TextInput } from './Text';

/** Room for the one-line message under the text field. */
const STATUS_ROOM = 40;

interface CategoryRowProps {
  index: number;
  category: Category;
  letter: string;
  answer: string;
  /** Set when this answer already counts for an earlier category: that category, e.g. "3. Foods". */
  repeatOf?: string;
  mode: InputMode;
  /** Shown under the input, e.g. why signing fell back to typing. */
  notice?: string;
  onChangeAnswer: (categoryId: string, text: string) => void;
  onChangeMode: (categoryId: string, mode: InputMode) => void;
  onRequestSign: (categoryId: string) => void;
  /** Fired when the player starts typing in the text field. `bottom`: how far down the row the field and its message reach. */
  onFocusInput?: (categoryId: string, bottom: number) => void;
  /** Fired when the player leaves the text field, with the answer's status. */
  onCommit?: (categoryId: string, status: SheetStatus) => void;
  /** Shows a Hint button when set. Pressing it asks for an example answer for this category. */
  onRequestHint?: (categoryId: string) => void;
  /** The Hint button's label, e.g. "Hint (3 left)". */
  hintLabel?: string;
  /** A hint is being fetched for this category. */
  hintBusy?: boolean;
  /** The player has no hint to spend. */
  hintDisabled?: boolean;
  /** How to play: draw a ring around the Sign button or the Type / Sign switch. */
  highlight?: 'sign' | 'mode';
}

function CategoryRowInner({
  index, category, letter, answer, repeatOf, mode, notice,
  onChangeAnswer, onChangeMode, onRequestSign, onFocusInput, onCommit, onRequestHint, hintLabel, hintBusy, hintDisabled, highlight,
}: CategoryRowProps) {
  const { colors, stroke } = useTheme();
  const [focused, setFocused] = useState(false);
  const fieldBottom = useRef(0);
  const focus = focused ? colors.focus : null;
  const checked = checkAnswer(answer, letter, category.id);
  const status: SheetStatus = checked === 'valid' && repeatOf ? 'repeated' : checked;
  const statusText =
    status === 'repeated' ? `✗ Already used for ${repeatOf}` :
    status === 'valid' ? `✓ Starts with ${letter}` : status === 'wrong-letter' ? `✗ Must start with ${letter}` : status === 'not-a-word' ? '✗ Not a word we know' : '';
  const statusColor = status === 'valid' ? colors.success : colors.danger;
  const ring = { borderColor: colors.primary, borderWidth: 4, borderRadius: RADIUS + 6, padding: 4 };

  return (
    <View
      style={[
        styles.row,
        { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: stroke },
      ]}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
          {index + 1}. {category.text}
        </Text>
        <View style={highlight === 'mode' ? ring : null}>
          <InputModeToggle value={mode} onChange={(m) => onChangeMode(category.id, m)} context={category.text} />
        </View>
      </View>

      {mode === 'keyboard' ? (
        <TextInput
          value={answer}
          onChangeText={(text) => onChangeAnswer(category.id, text)}
          onLayout={(event) => {
            fieldBottom.current = event.nativeEvent.layout.y + event.nativeEvent.layout.height;
          }}
          onFocus={() => {
            setFocused(true);
            onFocusInput?.(category.id, fieldBottom.current + STATUS_ROOM);
          }}
          onBlur={() => {
            setFocused(false);
            onCommit?.(category.id, status);
          }}
          selectionColor={colors.focus ?? undefined}
          placeholder={`${letter}…`}
          placeholderTextColor={colors.textMuted}
          autoCapitalize="words"
          autoCorrect={false}
          returnKeyType="done"
          maxLength={60}
          accessibilityLabel={`Answer for ${category.text}, starting with ${letter}`}
          style={[
            styles.input,
            { color: colors.text, borderColor: focus ?? colors.border, borderWidth: stroke, backgroundColor: colors.background },
            focus ? { outlineColor: focus } : null,
          ]}
        />
      ) : (
        <View style={styles.signRow}>
          <Text style={[styles.signed, { color: answer ? colors.text : colors.textMuted }]} numberOfLines={2}>
            {answer || 'No answer yet'}
          </Text>
          <View style={highlight === 'sign' ? ring : null}>
            <Button
              small
              label={answer ? 'Sign again' : 'Sign answer'}
              hint={`Opens the camera to sign your answer for ${category.text}`}
              onPress={() => onRequestSign(category.id)}
            />
          </View>
        </View>
      )}

      {statusText ? (
        <Text accessibilityLiveRegion="polite" style={[styles.status, { color: statusColor }]}>
          {statusText}
        </Text>
      ) : null}
      {notice ? (
        <Text accessibilityLiveRegion="polite" style={[styles.notice, { color: colors.text }]}>
          {notice}
        </Text>
      ) : null}
      {/* Offered only while the category has no answer that counts. */}
      {onRequestHint && status !== 'valid' ? (
        <Button
          label={hintBusy ? 'Getting a hint…' : (hintLabel ?? 'Hint')}
          variant="secondary"
          disabled={hintBusy || hintDisabled}
          hint={hintDisabled ? 'You have no hints to use' : `Uses one hint to fill in an answer for ${category.text}`}
          onPress={() => onRequestHint(category.id)}
        />
      ) : null}
    </View>
  );
}

export const CategoryRow = memo(CategoryRowInner);

const styles = StyleSheet.create({
  row: { borderRadius: RADIUS, padding: SPACE.md, gap: SPACE.sm },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACE.sm, flexWrap: 'wrap' },
  title: { fontSize: 19, fontWeight: '700', flexShrink: 1, flexGrow: 1, minWidth: 140 },
  input: { minHeight: TOUCH, borderRadius: RADIUS, paddingHorizontal: SPACE.md, fontSize: 20 },
  signRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md },
  signed: { flex: 1, fontSize: 20, fontWeight: '600' },
  status: { fontSize: 16, fontWeight: '700' },
  notice: { fontSize: 15 },
});
