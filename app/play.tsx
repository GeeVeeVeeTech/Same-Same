import { Redirect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AslCapture } from '@/components/AslCapture';
import { Button } from '@/components/Button';
import { CategoryRow } from '@/components/CategoryRow';
import {
  Mascot,
  REACTION_MS,
  SignPanel,
  letterPhrase,
  mascotForPlay,
  reactionForAnswer,
  timerPhrase,
  type MascotReaction,
} from '@/components/Mascot';
import { Timer } from '@/components/Timer';
import { confirm } from '@/confirm';
import { CRITICAL_PHASE_SECONDS, checkAnswer, spokenTime, type AnswerStatus, type InputMode } from '@/game';
import { haptic } from '@/haptics';
import { useCountdown } from '@/hooks/useCountdown';
import { getSignSpeakService } from '@/services';
import { useGameStore } from '@/store/gameStore';
import { RADIUS, SPACE, useTheme } from '@/theme';

const WARNING_SHOWN_MS = 6000;

export default function PlayScreen() {
  const router = useRouter();
  const { colors, stroke } = useTheme();
  const round = useGameStore((s) => s.round);
  const status = useGameStore((s) => s.status);
  const endsAt = useGameStore((s) => s.endsAt);
  const answers = useGameStore((s) => s.answers);
  const inputModes = useGameStore((s) => s.inputModes);
  const useMockAsl = useGameStore((s) => s.settings.useMockAsl);
  const setAnswer = useGameStore((s) => s.setAnswer);
  const setInputMode = useGameStore((s) => s.setInputMode);
  const finishRound = useGameStore((s) => s.finishRound);
  const abandonRound = useGameStore((s) => s.abandonRound);

  // Opened with no round in play (e.g. a reload on web): go home.
  const [missingAtMount] = useState(() => !round || status !== 'playing');

  const [signingFor, setSigningFor] = useState<string | null>(null);
  const [notices, setNotices] = useState<Record<string, string>>({});
  // Signing panel: intro (0 = letter, 1..n = categories) and timer warnings.
  // Docked mascot: thinking / success / retry / alert / idle, from mascotForPlay().
  const [introIndex, setIntroIndex] = useState<number | null>(0);
  const [warning, setWarning] = useState<number | null>(null);
  const [reaction, setReaction] = useState<MascotReaction | null>(null);
  const [recognizing, setRecognizing] = useState(false);
  const warningTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reactionTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (warningTimer.current) clearTimeout(warningTimer.current);
      if (reactionTimer.current) clearTimeout(reactionTimer.current);
    },
    [],
  );

  const react = useCallback((next: MascotReaction | null) => {
    if (!next) return;
    setReaction(next);
    haptic(next === 'success' ? 'success' : 'warning');
    if (reactionTimer.current) clearTimeout(reactionTimer.current);
    reactionTimer.current = setTimeout(() => setReaction(null), REACTION_MS);
  }, []);

  const remaining = useCountdown({
    endsAt: status === 'playing' ? endsAt : null,
    onWarning: (mark) => {
      // Visual first (Marley + Timer change), haptic as a backup. No audio.
      setWarning(mark);
      haptic(mark <= CRITICAL_PHASE_SECONDS ? 'critical' : 'warning');
      AccessibilityInfo.announceForAccessibility(`${spokenTime(mark)} left`);
      if (warningTimer.current) clearTimeout(warningTimer.current);
      warningTimer.current = setTimeout(() => setWarning(null), WARNING_SHOWN_MS);
    },
    onDone: () => {
      haptic('round-end');
      finishRound('time-up');
    },
  });

  // Any finish (timer or button) lands on Results.
  useEffect(() => {
    if (status === 'finished') router.replace('/results');
  }, [status, router]);

  const service = useMemo(
    () => getSignSpeakService({ useMock: useMockAsl, letter: () => useGameStore.getState().round?.letter }),
    [useMockAsl],
  );

  const onChangeMode = useCallback(
    (categoryId: string, mode: InputMode) => {
      haptic('tap');
      setInputMode(categoryId, mode);
      setNotices((n) => (n[categoryId] ? { ...n, [categoryId]: '' } : n));
    },
    [setInputMode],
  );
  const onCommit = useCallback(
    (_categoryId: string, answerStatus: AnswerStatus) => react(reactionForAnswer(answerStatus)),
    [react],
  );

  if (missingAtMount) return <Redirect href="/" />;
  if (!round) return null;

  const introItems = [letterPhrase(round.letter), ...round.categories.map((c) => c.text)];
  const introCategoryId = introIndex !== null && introIndex > 0 ? round.categories[introIndex - 1]?.id : undefined;
  const signingCategory = round.categories.find((c) => c.id === signingFor);

  let signing = null;
  if (warning !== null) {
    signing = (
      <SignPanel
        tone={warning <= CRITICAL_PHASE_SECONDS ? 'critical' : 'warning'}
        caption={`⚠ ${timerPhrase(warning)}!`}
        signText={timerPhrase(warning)}
      />
    );
  } else if (introIndex !== null) {
    signing = (
      <SignPanel
        caption={introIndex === 0 ? introItems[0] : `${introIndex} of ${round.categories.length}: ${introItems[introIndex]}`}
        signText={introItems[introIndex]}
        onSignEnd={() => setIntroIndex((i) => (i === null || i + 1 >= introItems.length ? null : i + 1))}
      />
    );
  }

  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} style={[styles.screen, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={96}>
        <View style={[styles.header, { borderBottomColor: colors.border, borderBottomWidth: stroke }]}>
          <View style={styles.headerRow}>
            <View
              accessible
              accessibilityLabel={`Round letter ${round.letter}`}
              style={[styles.letterBadge, { backgroundColor: colors.primary }]}>
              <Text style={[styles.letter, { color: colors.onPrimary }]}>{round.letter}</Text>
            </View>
            {/* Marley is docked beside the timer, never over the answers. */}
            <View style={styles.dock}>
              <Mascot state={mascotForPlay({ recognizing, reaction, remainingSeconds: remaining })} size={56} animated />
              <Timer remainingSeconds={remaining} />
            </View>
          </View>
          {signing}
          {introIndex !== null && warning === null ? (
            <Button label="Skip signed intro" variant="secondary" onPress={() => setIntroIndex(null)} />
          ) : null}
        </View>

        <ScrollView contentContainerStyle={styles.list} keyboardShouldPersistTaps="handled">
          {round.categories.map((category, index) => (
            <CategoryRow
              key={category.id}
              index={index}
              category={category}
              letter={round.letter}
              answer={answers[category.id] ?? ''}
              mode={inputModes[category.id] ?? 'keyboard'}
              notice={notices[category.id]}
              highlighted={category.id === introCategoryId}
              onChangeAnswer={setAnswer}
              onChangeMode={onChangeMode}
              onRequestSign={setSigningFor}
              onCommit={onCommit}
            />
          ))}
          <Button label="Finish round" onPress={() => finishRound('player')} hint="Ends the round now and shows your score" />
          <Button
            label="Quit round"
            variant="secondary"
            onPress={() =>
              confirm('Quit this round?', 'Your answers will not be scored.', 'Quit', () => {
                router.dismissTo('/');
                abandonRound();
              })
            }
          />
        </ScrollView>
      </KeyboardAvoidingView>

      <AslCapture
        visible={signingCategory !== undefined}
        categoryText={signingCategory?.text ?? ''}
        letter={round.letter}
        service={service}
        remainingSeconds={remaining}
        onClose={() => setSigningFor(null)}
        onRecognizingChange={setRecognizing}
        onRecognitionOutcome={react}
        onAccept={(text) => {
          if (!signingCategory) return;
          setAnswer(signingCategory.id, text);
          setSigningFor(null);
          onCommit(signingCategory.id, checkAnswer(text, round.letter));
        }}
        onUseKeyboard={(reason) => {
          if (!signingCategory) return;
          setInputMode(signingCategory.id, 'keyboard');
          if (reason) {
            setNotices((n) => ({ ...n, [signingCategory.id]: reason }));
          }
          setSigningFor(null);
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { padding: SPACE.md, gap: SPACE.sm },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dock: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm },
  letterBadge: { width: 72, height: 72, borderRadius: RADIUS, alignItems: 'center', justifyContent: 'center' },
  letter: { fontSize: 48, fontWeight: '900' },
  list: { padding: SPACE.md, gap: SPACE.md, width: '100%', maxWidth: 640, alignSelf: 'center' },
});
