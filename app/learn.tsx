import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Image, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AslCapture } from '@/components/AslCapture';
import { BoneStack, Button } from '@/components/Button';
import { CategoryRow } from '@/components/CategoryRow';
import { HillBackground } from '@/components/HillBackground';
import { BoneTimer } from '@/components/BoneTimer';
import { mascotForPlay } from '@/components/Mascot';
import { Text } from '@/components/Text';
import { Timer } from '@/components/Timer';
import { DIDNT_CATCH_THAT } from '@/game';
import { haptic } from '@/haptics';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import {
  COACH_MARKS,
  DEMO_CATEGORIES,
  DEMO_LETTER,
  DEMO_TIMER_SECONDS,
  DEMO_WORD,
  DONE_STEP,
  EXPLAIN_STEP,
  RESULT_STEP,
  SIGN_STEP,
  type CoachTarget,
} from '@/learn/content';
import { DemoCamera } from '@/learn/DemoCamera';
import { useCompleteLearn } from '@/learn/useLearnGate';
import { INITIAL_WALK, WALK_STEP_COUNT, canRetry, canSign, stepNumber, walkReducer } from '@/learn/walkthrough';
import { getRealtimeMinter, getSignSpeakService } from '@/services';
import { CONTENT_WIDTH, RADIUS, SPACE, scaled, useTheme } from '@/theme';

/** The demo clock runs from here to 0:00 on the "time runs out" step. */
const RUN_DOWN_FROM_SECONDS = 10;
const RUN_DOWN_TICK_MS = 300;
/** "Watch Marley": how much of the round goes by at each tick. */
const WATCH_STEP_SECONDS = 10;

const noop = () => {};

/**
 * One part of the demo screen. `lit` draws the spotlight ring; `dim` fades it
 * back so the lit part stands out.
 */
function Spot({ lit, dim, style, children }: { lit: boolean; dim: boolean; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={[style, styles.spot, lit ? { borderColor: colors.primary } : null, dim ? styles.dim : null]}>{children}</View>
  );
}

/**
 * How to play: a guided walkthrough over a demo of the real play screen.
 *
 *   1. Coach marks: the letter, the categories, the timer, Marley and the bone, Sign, the camera view, Type, Finish round.
 *   2. The player signs one word for the first category, on the real recognition path.
 *   3. The answer lands in the category, accepted or rejected by the real rules.
 *   4. "Repeat, then Finish round", and the timer runs to 0:00 to show the round ending.
 *   5. Finish, back to the home screen.
 *
 * Opened by itself on first run (useLearnGate on the home screen) and from
 * Settings (`?replay=1`). Finishing or skipping marks it done; a replay changes nothing.
 */
export default function LearnScreen() {
  const router = useRouter();
  const { colors, stroke } = useTheme();
  const { replay } = useLocalSearchParams<{ replay?: string }>();
  const isReplay = replay === '1';
  const completeLearn = useCompleteLearn();
  const reduceMotion = useReduceMotion();

  const [walk, dispatch] = useReducer(walkReducer, INITIAL_WALK);
  const [signing, setSigning] = useState(false);
  const [remaining, setRemaining] = useState(DEMO_TIMER_SECONDS);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);

  const { step, result } = walk;
  const target: CoachTarget | null = step.kind === 'coach' ? COACH_MARKS[step.index].target : null;
  const coaching = step.kind === 'coach';
  const explaining = step.kind === 'explain';
  const watching = target === 'marley';
  /** These steps show the camera view in place of the play screen. */
  const camera = target === 'connect' || target === 'read' ? target : null;
  const first = DEMO_CATEGORIES[0];

  const service = useMemo(() => getSignSpeakService({ letter: () => DEMO_LETTER }), []);
  const realtimeMint = useMemo(() => getRealtimeMinter(), []);

  // The demo clock: stopped at the round length, except on two steps. On "Watch Marley" a whole round
  // goes by in a few seconds, so she gets to the bone. On the "time runs out" step the last seconds
  // count down to 0:00. When the system asks for less motion, it jumps to halfway and to 0:00 instead.
  useEffect(() => {
    let value = DEMO_TIMER_SECONDS;
    if (explaining) value = reduceMotion ? 0 : RUN_DOWN_FROM_SECONDS;
    else if (watching && reduceMotion) value = DEMO_TIMER_SECONDS / 2;
    const show = setTimeout(() => setRemaining(value), 0);
    if (!(explaining || watching) || reduceMotion) return () => clearTimeout(show);
    const tick = setInterval(() => {
      value = Math.max(0, value - (watching ? WATCH_STEP_SECONDS : 1));
      setRemaining(value);
      if (value <= 0) {
        clearInterval(tick);
        if (explaining) haptic('round-end');
      }
    }, RUN_DOWN_TICK_MS);
    return () => {
      clearTimeout(show);
      clearInterval(tick);
    };
  }, [explaining, watching, reduceMotion]);

  // Keep the lit part on screen: the Finish round button is at the bottom of the list.
  useEffect(() => {
    if (target === 'submit') scroll.current?.scrollToEnd({ animated: !reduceMotion });
    else scroll.current?.scrollTo({ y: 0, animated: !reduceMotion });
  }, [target, step.kind, reduceMotion]);

  const markDone = useCallback(() => {
    if (!isReplay) completeLearn();
  }, [isReplay, completeLearn]);

  /** Skip or Close: back to where the player came from. */
  const skip = () => {
    markDone();
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };
  /** Finish: home. */
  const finish = () => {
    markDone();
    if (router.canDismiss()) router.dismissTo('/');
    else router.replace('/');
  };

  const next = () => {
    haptic('tap');
    dispatch({ type: 'next' });
  };

  // ---- What the caption card says on this step.
  let title: string;
  let caption: string;
  const extra: string[] = [];
  if (step.kind === 'coach') {
    title = COACH_MARKS[step.index].title;
    caption = COACH_MARKS[step.index].caption;
  } else if (step.kind === 'sign') {
    title = SIGN_STEP.title;
    caption = canSign(walk) ? SIGN_STEP.caption(DEMO_LETTER, first.text) : SIGN_STEP.outOfTries;
  } else if (step.kind === 'result') {
    title = RESULT_STEP.title;
    if (!result) {
      caption = RESULT_STEP.skipped;
    } else {
      extra.push(result.heard ? `Sign-Speak read: "${result.heard}"` : 'Nothing was recognized.');
      if (result.accepted) {
        caption = RESULT_STEP.accepted(result.answer, DEMO_LETTER);
      } else {
        caption = RESULT_STEP.rejected;
        extra.push(`${DIDNT_CATCH_THAT}. ${result.detail}`);
        if (!canSign(walk)) extra.push(SIGN_STEP.outOfTries);
      }
    }
  } else if (step.kind === 'explain') {
    title = EXPLAIN_STEP.title;
    caption = EXPLAIN_STEP.caption;
    if (remaining <= 0) extra.push(EXPLAIN_STEP.timeUp);
  } else {
    title = DONE_STEP.title;
    caption = DONE_STEP.caption;
  }

  const answer = result?.accepted ? result.answer : '';
  const notice = step.kind !== 'coach' && result && !result.accepted ? `${DIDNT_CATCH_THAT}. ${result.detail}` : '';
  const reaction = step.kind === 'result' && result ? (result.accepted ? 'success' : 'retry') : null;
  const mayOpenCamera = step.kind === 'sign' && canSign(walk);
  // Outside the coach marks nothing is dimmed, except the other two rows while the first one is in use.
  const dimOthers = step.kind === 'sign' || step.kind === 'result';

  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} style={[styles.screen, { backgroundColor: colors.background }]}>
      <HillBackground />
      <ScrollView ref={scroll} contentContainerStyle={styles.demo} keyboardShouldPersistTaps="handled">
        {camera ? (
          <DemoCamera key={camera} show={camera} category={first.text} letter={DEMO_LETTER} word={DEMO_WORD} />
        ) : (
          <>
            {/* The same header as the play screen: letter, timer, and Marley's walk to the bone. */}
            <View style={[styles.header, { borderBottomColor: colors.border, borderBottomWidth: stroke }]}>
              <View style={styles.headerRow}>
                <Spot lit={target === 'letter'} dim={coaching && target !== 'letter'}>
                  <View accessible accessibilityLabel={`Round letter ${DEMO_LETTER}`} style={[styles.letterBadge, { backgroundColor: colors.primary }]}>
                    <Text font="button" style={[styles.letter, { color: colors.onPrimary }]}>{DEMO_LETTER}</Text>
                  </View>
                </Spot>
                <Spot lit={target === 'timer'} dim={coaching && target !== 'timer' && !watching}>
                  <Timer remainingSeconds={remaining} paused={!explaining && !watching} />
                </Spot>
              </View>
              <Spot lit={watching} dim={coaching && !watching}>
                <BoneTimer
                  totalSeconds={DEMO_TIMER_SECONDS}
                  remainingSeconds={remaining}
                  tickMs={RUN_DOWN_TICK_MS}
                  eating={remaining <= 0 && !reduceMotion}
                  mascot={mascotForPlay({ recognizing: false, reaction, remainingSeconds: remaining })}
                />
              </Spot>
            </View>

            <Spot
              lit={target === 'categories'}
              dim={coaching && target !== 'categories' && target !== 'sign' && target !== 'type'}
              style={styles.list}>
              {DEMO_CATEGORIES.map((category, index) => {
                const isFirst = index === 0;
                const faded = !isFirst && (dimOthers || target === 'sign' || target === 'type');
                return (
                  // Only the first row's Sign button is live, and only on the signing step.
                  <View key={category.id} pointerEvents={isFirst && mayOpenCamera ? 'auto' : 'none'} style={faded ? styles.dim : null}>
                    <CategoryRow
                      index={index}
                      category={category}
                      letter={DEMO_LETTER}
                      answer={isFirst ? answer : ''}
                      mode={isFirst ? 'asl' : 'keyboard'}
                      notice={isFirst ? notice : undefined}
                      highlight={isFirst ? (target === 'sign' || mayOpenCamera ? 'sign' : target === 'type' ? 'mode' : undefined) : undefined}
                      onChangeAnswer={noop}
                      onChangeMode={noop}
                      onRequestSign={() => mayOpenCamera && setSigning(true)}
                    />
                  </View>
                );
              })}
            </Spot>

            <Spot lit={target === 'submit'} dim={coaching && target !== 'submit'} style={styles.submit}>
              <View pointerEvents="none">
                <Button label="Finish round" onPress={noop} />
              </View>
            </Spot>
          </>
        )}
      </ScrollView>

      {/* The caption card: what the lit part is, and the way forward. */}
      <View style={[styles.card, { backgroundColor: colors.panel, borderTopColor: colors.border, borderTopWidth: stroke }]}>
        <Text style={[styles.progress, { color: colors.textMuted }]}>
          Step {stepNumber(step)} of {WALK_STEP_COUNT}
        </Text>
        <View accessible accessibilityLiveRegion="polite" style={styles.words}>
          <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>{title}</Text>
          <Text style={[styles.caption, { color: colors.text }]}>{caption}</Text>
          {extra.map((line) => (
            <Text key={line} style={[styles.caption, styles.extra, { color: colors.text }]}>{line}</Text>
          ))}
        </View>
        {step.kind === 'sign' && canSign(walk) ? (
          <Image
            source={require('../assets/learn/signing.png')}
            accessibilityLabel="A signer with hands and face in the camera picture"
            resizeMode="contain"
            style={styles.picture}
          />
        ) : null}

        <View style={stepNumber(step) > 1 && styles.actions}>
          {step.kind === 'done' ? (
            <Button label={isReplay ? 'Done' : 'Start playing'} onPress={finish} />
          ) : step.kind === 'sign' && canSign(walk) ? (
            <Button label="Continue without signing" variant="secondary" onPress={next} />
          ) : canRetry(walk) ? (
            <>
              <BoneStack>
                <Button label="Try again" onPress={() => dispatch({ type: 'retry' })} />
                <Button label="Continue" variant="secondary" onPress={next} />
              </BoneStack>
            </>
          ) : (
            <Button label="Next" onPress={next} />
          )}
          <View style={styles.row}>
            {stepNumber(step) > 1 ? (
              <Button small label="Back" variant="secondary" style={styles.half} onPress={() => dispatch({ type: 'back' })} />
            ) : null}
            {step.kind !== 'done' ? (
              <Button
                small={stepNumber(step) > 1}
                label={isReplay ? 'Close' : 'Skip'}
                variant="secondary"
                style={styles.half}
                onPress={skip}
                hint={isReplay ? 'Closes How to play' : 'Skips How to play. You can open it later from the main menu.'}
              />
            ) : null}
          </View>
        </View>
      </View>

      <AslCapture
        visible={signing}
        categoryText={first.text}
        letter={DEMO_LETTER}
        service={service}
        realtimeMint={realtimeMint}
        remainingSeconds={DEMO_TIMER_SECONDS}
        untimed
        onClose={() => setSigning(false)}
        onUseKeyboard={() => setSigning(false)}
        onAccept={(text, heard) => {
          setSigning(false);
          haptic('success');
          dispatch({ type: 'signed', verdict: { kind: 'accepted', answer: text }, heard, letter: DEMO_LETTER });
        }}
        onRejected={(verdict, heard) => {
          setSigning(false);
          haptic('warning');
          dispatch({ type: 'signed', verdict, heard, letter: DEMO_LETTER });
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  demo: { paddingBottom: SPACE.lg, width: '100%', maxWidth: CONTENT_WIDTH, alignSelf: 'center' },
  header: { padding: SPACE.md, gap: SPACE.sm },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  letterBadge: { width: scaled(72), height: scaled(72), borderRadius: RADIUS, alignItems: 'center', justifyContent: 'center' },
  letter: { fontSize: 48, lineHeight: 64, fontWeight: '900' },
  list: { margin: SPACE.sm, gap: SPACE.md },
  submit: { marginHorizontal: SPACE.sm },
  // The ring is always there (transparent) so lighting a part does not shift the layout.
  spot: { borderWidth: 4, borderColor: 'transparent', borderRadius: RADIUS + 6, padding: 4 },
  dim: { opacity: 0.3 },
  card: { padding: SPACE.md, gap: SPACE.sm, width: '100%', maxWidth: CONTENT_WIDTH, alignSelf: 'center' },
  progress: { fontSize: 14, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  words: { gap: SPACE.xs },
  title: { fontSize: 22, fontWeight: '800' },
  caption: { fontSize: 18, lineHeight: 25 },
  extra: { fontWeight: '700' },
  picture: { width: '100%', height: scaled(110) },
  // On the first step Next and Skip are both bones, so they stack. After that Skip is half of a row of small buttons.
  actions: { gap: SPACE.sm },
  row: { flexDirection: 'row', gap: SPACE.sm },
  half: { flex: 1 },
});
