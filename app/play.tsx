import { Redirect, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, BackHandler, Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/auth';
import { AslCapture } from '@/components/AslCapture';
import { BoneTimer, EAT_MS } from '@/components/BoneTimer';
import { BoneStack, Button } from '@/components/Button';
import { CategoryRow } from '@/components/CategoryRow';
import { useForfeitRound } from '@/components/HeaderBack';
import { HillBackground } from '@/components/HillBackground';
import {
  REACTION_MS,
  mascotForPlay,
  reactionForAnswer,
  timerPhrase,
  type MascotReaction,
} from '@/components/Mascot';
import { Text } from '@/components/Text';
import { Timer } from '@/components/Timer';
import { TimesUpModal } from '@/components/TimesUpModal';
import { CRITICAL_PHASE_SECONDS, checkSheet, liveStreak, sheetStatus, spokenTime, type InputMode, type SheetStatus } from '@/game';
import { haptic } from '@/haptics';
import { useCountdown } from '@/hooks/useCountdown';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { getRealtimeMinter, getSignSpeakService } from '@/services';
import { hintFailureText, spendHint } from '@/services/hints';
import { useGameStore } from '@/store/gameStore';
import { CONTENT_WIDTH, RADIUS, SPACE, scaled, useTheme } from '@/theme';

const WARNING_SHOWN_MS = 6000;

export default function PlayScreen() {
  const router = useRouter();
  const { colors, stroke } = useTheme();
  const round = useGameStore((s) => s.round);
  const status = useGameStore((s) => s.status);
  const endsAt = useGameStore((s) => s.endsAt);
  const answers = useGameStore((s) => s.answers);
  const inputModes = useGameStore((s) => s.inputModes);
  const setAnswer = useGameStore((s) => s.setAnswer);
  const setInputMode = useGameStore((s) => s.setInputMode);
  const finishRound = useGameStore((s) => s.finishRound);
  const forfeitRound = useForfeitRound();
  const pauseTimer = useGameStore((s) => s.pauseTimer);
  const resumeTimer = useGameStore((s) => s.resumeTimer);
  const answerLog = useGameStore((s) => s.answerLog);
  const noteSignMiss = useGameStore((s) => s.noteSignMiss);
  // A scored Daily Letter round: the sign streak multiplies points, and hints are off.
  const scoredDaily = useGameStore((s) => s.mode === 'daily' && s.dailyScored);
  // Multiplayer rounds (pass and play, turn-based matches): no hints, and they end somewhere other than Results.
  const mode = useGameStore((s) => s.mode);
  const matchId = useGameStore((s) => s.matchId);
  // Read once: the turn moves to the next player as soon as time is up, while this screen still shows.
  const [passPlayer] = useState(() => {
    const s = useGameStore.getState();
    return s.mode === 'pass' && s.passGame ? (s.passGame.players[s.passGame.turn]?.name ?? null) : null;
  });
  const multiplayer = mode === 'pass' || mode === 'match';
  const auth = useAuth();

  // Opened with no round in play (e.g. a reload on web): go home.
  const [missingAtMount] = useState(() => !round || status !== 'playing');

  // When time runs out, Marley eats the bone, then signs "Time's up!" in a pop-up, and then the app
  // moves on. With reduce motion on she does not eat the bone.
  const finishReason = useGameStore((s) => s.finishReason);
  const reduceMotion = useReduceMotion();
  const timeUp = status === 'finished' && finishReason === 'time-up' && !missingAtMount;
  const eating = timeUp && !reduceMotion;
  const [popUp, setPopUp] = useState<'waiting' | 'open' | 'done'>('waiting');

  const [signingFor, setSigningFor] = useState<string | null>(null);
  const [notices, setNotices] = useState<Record<string, string>>({});
  // Timer warnings show as a banner under the header.
  // Docked mascot: thinking / success / retry / alert / idle, from mascotForPlay().
  const [warning, setWarning] = useState<number | null>(null);
  const [reaction, setReaction] = useState<MascotReaction | null>(null);
  const [recognizing, setRecognizing] = useState(false);
  // Hints: the category one is being fetched for, and the balance the server last reported.
  const [hintFor, setHintFor] = useState<string | null>(null);
  const [hintBalance, setHintBalance] = useState<number | null>(null);
  const hintBusy = useRef(false);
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

  // Any finish (timer or button) lands on Results. A multiplayer round goes back to its game instead:
  // the next handoff in pass and play, or the match, which sends the answers.
  useEffect(() => {
    if (status !== 'finished') return;
    const leave = () => {
      if (mode === 'pass') router.replace('/pass');
      else if (mode === 'match' && matchId) router.replace({ pathname: '/match', params: { id: matchId } });
      else router.replace('/results');
    };
    if (!timeUp || popUp === 'done') return leave();
    if (popUp === 'open') return;
    Keyboard.dismiss();
    const timer = setTimeout(() => setPopUp('open'), eating ? EAT_MS : 0);
    return () => clearTimeout(timer);
  }, [status, timeUp, eating, popUp, mode, matchId, router]);

  // Android's own back button does the same as the one in the header: it asks, then forfeits.
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        forfeitRound();
        return true;
      });
      return () => sub.remove();
    }, [forfeitRound]),
  );

  const service = useMemo(
    () => getSignSpeakService({ letter: () => useGameStore.getState().round?.letter }),
    [],
  );

  // Realtime sessions when this build can use them; null means clip upload.
  const realtimeMint = useMemo(() => getRealtimeMinter(), []);

  // The clock stops while the player signs, and starts again when the sheet closes.
  const openSigning = useCallback(
    (categoryId: string) => {
      pauseTimer();
      setSigningFor(categoryId);
    },
    [pauseTimer],
  );
  const closeSigning = useCallback(() => {
    setSigningFor(null);
    setRecognizing(false);
    resumeTimer();
  }, [resumeTimer]);

  const onChangeMode = useCallback(
    (categoryId: string, mode: InputMode) => {
      haptic('tap');
      setInputMode(categoryId, mode);
      setNotices((n) => (n[categoryId] ? { ...n, [categoryId]: '' } : n));
    },
    [setInputMode],
  );
  const onCommit = useCallback(
    (_categoryId: string, answerStatus: SheetStatus) => react(reactionForAnswer(answerStatus)),
    [react],
  );

  // Android: the window does not shrink for the keyboard (edge-to-edge), so it covers the lower categories.
  // The list gets that much room at its end, and the category being typed in (its name, the text field
  // and the message under it) moves to the top. If that is too tall, the field and the message win.
  // The list keeps its size: when a list shrinks, Android scrolls it by itself, to the wrong place.
  const list = useRef<ScrollViewInstance>(null);
  const rowTops = useRef<Record<string, number>>({});
  const listHeight = useRef(0);
  const typingIn = useRef<{ categoryId: string; bottom: number } | null>(null);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const showTypingRow = useCallback(() => {
    if (keyboardHeight === 0 || !typingIn.current) return;
    const { categoryId, bottom } = typingIn.current;
    const top = rowTops.current[categoryId];
    if (top === undefined) return;
    const room = listHeight.current - keyboardHeight;
    list.current?.scrollTo({ y: Math.max(0, top - SPACE.sm, top + bottom - room), animated: true });
  }, [keyboardHeight]);
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const shown = Keyboard.addListener('keyboardDidShow', (event) => setKeyboardHeight(event.endCoordinates.height));
    const hidden = Keyboard.addListener('keyboardDidHide', () => setKeyboardHeight(0));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);
  // Runs when the keyboard opens or changes height.
  useEffect(showTypingRow, [showTypingRow]);
  const onFocusInput = useCallback(
    (categoryId: string, bottom: number) => {
      typingIn.current = { categoryId, bottom };
      // Moving to another text field while the keyboard is already open.
      showTypingRow();
    },
    [showTypingRow],
  );

  const signedIn = auth.status === 'signed-in';
  const refreshProfile = auth.refreshProfile;
  const requestHint = useCallback(
    (categoryId: string) => {
      const say = (text: string) => setNotices((n) => ({ ...n, [categoryId]: text }));
      if (!signedIn) return say('Sign in to use hints. Open Account from the home screen.');
      const playing = useGameStore.getState().round;
      if (!playing || hintBusy.current) return;
      hintBusy.current = true;
      setHintFor(categoryId);
      haptic('tap');
      const given = useGameStore.getState().answers;
      const used = playing.categories.flatMap((c) => (c.id !== categoryId && given[c.id]?.trim() ? [given[c.id]] : []));
      void spendHint(categoryId, playing.letter, used)
        .then((spent) => {
          const state = useGameStore.getState();
          // The round ended or changed while the hint was on its way. It was still spent.
          const current = state.round === playing && state.status === 'playing';
          if (spent.ok) {
            setHintBalance(spent.data.balance);
            void refreshProfile();
            if (!current) return;
            setAnswer(categoryId, spent.data.answer, 'hint');
            say('Filled in by a hint.');
            react(reactionForAnswer(sheetStatus(playing, useGameStore.getState().answers, categoryId)));
          } else if (current) {
            say(hintFailureText(spent.code, spent.message));
          }
        })
        .finally(() => {
          hintBusy.current = false;
          setHintFor(null);
        });
    },
    [signedIn, refreshProfile, setAnswer, react],
  );

  if (missingAtMount) return <Redirect href="/" />;
  if (!round) return null;

  // An answer given twice counts once: the later category says where it was used.
  const checked = checkSheet(round, answers);
  const repeatOf = (index: number) => {
    const first = checked[index].repeatOf;
    return first === undefined ? undefined : `${first + 1}. ${round.categories[first].text}`;
  };

  const signingCategory = round.categories.find((c) => c.id === signingFor);

  const critical = warning !== null && warning <= CRITICAL_PHASE_SECONDS;

  const streak = liveStreak(answerLog, round, answers);
  const streakText = scoredDaily && streak.multiplier > 1 ? `Sign streak ${streak.streak} · ×${streak.multiplier}` : `Sign streak ${streak.streak}`;
  const hintsLeft = hintBalance ?? auth.profile?.hintBalance ?? null;
  // The Hint button works only while there is a hint to spend.
  const canHint = signedIn && hintsLeft !== null && hintsLeft > 0;
  const hintLabel = !signedIn ? 'Hint (sign in to use)' : hintsLeft === null ? 'Hint' : `Hint (${hintsLeft} left)`;

  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} style={[styles.screen, { backgroundColor: colors.background }]}>
      <HillBackground />
      {/* iOS only. Android makes room inside the list instead (keyboardHeight). */}
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={96}>
        <View style={[styles.header, { borderBottomColor: colors.border, borderBottomWidth: stroke }]}>
         <View style={styles.headerColumn}>
          <View style={styles.headerRow}>
            <View
              accessible
              accessibilityLabel={`Round letter ${round.letter}`}
              style={[styles.letterBadge, { backgroundColor: colors.primary }]}>
              <Text font="button" style={[styles.letter, { color: colors.onPrimary }]}>{round.letter}</Text>
            </View>
            <Timer remainingSeconds={remaining} paused={signingFor !== null} />
          </View>
          {/* Marley walks to the bone as time passes. She stays in the header, never over the answers. */}
          <BoneTimer
            totalSeconds={round.timerSeconds}
            remainingSeconds={remaining}
            eating={eating}
            mascot={mascotForPlay({ recognizing, reaction, remainingSeconds: remaining })}
          />
          {passPlayer ? (
            <Text accessibilityRole="header" style={[styles.turn, { color: colors.text }]}>
              {passPlayer}&apos;s turn
            </Text>
          ) : null}
          {streak.streak >= 2 ? (
            <View
              accessible
              accessibilityLiveRegion="polite"
              accessibilityLabel={`Sign streak: ${streak.streak} in a row${scoredDaily && streak.multiplier > 1 ? `, points times ${streak.multiplier}` : ''}`}
              style={[styles.streak, { backgroundColor: colors.surface, borderColor: colors.success, borderWidth: stroke }]}>
              <Text style={[styles.streakText, { color: colors.text }]}>🤟 {streakText}</Text>
            </View>
          ) : null}
          {warning !== null ? (
            <View
              accessible
              accessibilityRole="alert"
              style={[
                styles.warning,
                { backgroundColor: critical ? colors.danger : colors.warning, borderColor: critical ? colors.onDanger : colors.onWarning },
              ]}>
              <Text font="banner" style={[styles.warningText, { color: critical ? colors.onDanger : colors.onWarning }]}>
                ⚠ {timerPhrase(warning)}!
              </Text>
            </View>
          ) : null}
         </View>
        </View>

        {/* The round is over while Marley eats the bone, so nothing here can be pressed (a hint would still be spent). */}
        <ScrollView
          ref={list}
          onLayout={(event) => {
            listHeight.current = event.nativeEvent.layout.height;
          }}
          // Android's own scroll to the text field would get in the way of showTypingRow.
          scrollsChildToFocus={false}
          pointerEvents={status === 'playing' ? 'auto' : 'none'}
          contentContainerStyle={[styles.list, keyboardHeight > 0 && { paddingBottom: keyboardHeight + SPACE.lg }]}
          keyboardShouldPersistTaps="handled">
          {round.categories.map((category, index) => (
            <View
              key={category.id}
              onLayout={(event) => {
                rowTops.current[category.id] = event.nativeEvent.layout.y;
              }}>
              <CategoryRow
                index={index}
                category={category}
                letter={round.letter}
                answer={answers[category.id] ?? ''}
                repeatOf={repeatOf(index)}
                mode={inputModes[category.id] ?? 'keyboard'}
                notice={notices[category.id]}
                onChangeAnswer={setAnswer}
                onChangeMode={onChangeMode}
                onRequestSign={openSigning}
                onFocusInput={onFocusInput}
                onCommit={onCommit}
                onRequestHint={scoredDaily || multiplayer ? undefined : requestHint}
                hintLabel={hintLabel}
                hintBusy={hintFor === category.id}
                hintDisabled={!canHint}
              />
            </View>
          ))}
          <BoneStack>
            <Button label="Finish round" onPress={() => finishRound('player')} hint="Ends the round now and shows your score" />
            <Button
              label="Quit round"
              variant="secondary"
              onPress={forfeitRound}
            />
          </BoneStack>
        </ScrollView>
      </KeyboardAvoidingView>

      <AslCapture
        visible={signingCategory !== undefined}
        categoryText={signingCategory?.text ?? ''}
        letter={round.letter}
        service={service}
        realtimeMint={realtimeMint}
        remainingSeconds={remaining}
        onClose={closeSigning}
        onRecognizingChange={setRecognizing}
        onRecognitionOutcome={react}
        onSignMiss={() => {
          if (signingCategory) noteSignMiss(signingCategory.id);
        }}
        onAccept={(text) => {
          if (!signingCategory) return;
          // Only a confident read with the round letter gets here. It is submitted at once;
          // then straight back to the list.
          setAnswer(signingCategory.id, text, 'sign');
          setNotices((n) => ({ ...n, [signingCategory.id]: '' }));
          react(reactionForAnswer(sheetStatus(round, { ...answers, [signingCategory.id]: text }, signingCategory.id)));
          closeSigning();
        }}
        onUseKeyboard={(reason) => {
          if (!signingCategory) return;
          setInputMode(signingCategory.id, 'keyboard');
          if (reason) {
            setNotices((n) => ({ ...n, [signingCategory.id]: reason }));
          }
          closeSigning();
        }}
      />
      {timeUp && popUp === 'open' ? <TimesUpModal onDone={() => setPopUp('done')} /> : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { padding: SPACE.md },
  // The same column as the answers below.
  headerColumn: { gap: SPACE.sm, width: '100%', maxWidth: CONTENT_WIDTH - 2 * SPACE.md, alignSelf: 'center' },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  warning: { borderRadius: RADIUS, borderWidth: 3, padding: SPACE.md, alignItems: 'center' },
  warningText: { fontSize: 20, fontWeight: '800' },
  streak: { borderRadius: RADIUS, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.md, alignSelf: 'flex-start' },
  streakText: { fontSize: 17, fontWeight: '800' },
  turn: { fontSize: 20, fontWeight: '800' },
  letterBadge: { width: scaled(72), height: scaled(72), borderRadius: RADIUS, alignItems: 'center', justifyContent: 'center' },
  letter: { fontSize: 48, lineHeight: 64, fontWeight: '900' },
  list: { padding: SPACE.md, gap: SPACE.md, width: '100%', maxWidth: CONTENT_WIDTH, alignSelf: 'center' },
});
