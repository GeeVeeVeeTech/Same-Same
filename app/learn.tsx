import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Image, StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';

import { AslCapture } from '@/components/AslCapture';
import { Button } from '@/components/Button';
import { CategoryRow } from '@/components/CategoryRow';
import { Mascot } from '@/components/Mascot';
import { Body, Heading, Screen } from '@/components/Screen';
import { checkAnswer, type InputMode } from '@/game';
import { haptic } from '@/haptics';
import { LEARN_PAGES, LEARN_STEP_COUNT, PRACTICE_CATEGORIES, PRACTICE_LETTER, type LearnPage } from '@/learn/content';
import { useCompleteLearn } from '@/learn/useLearnGate';
import { getRealtimeMinter, getSignSpeakService } from '@/services';
import { useGameStore } from '@/store/gameStore';
import { RADIUS, SPACE, useTheme } from '@/theme';

/** Placeholder pictures for now: see assets/learn/README.md. */
const PICTURES: Record<LearnPage['id'], { source: ImageSourcePropType; label: string }[]> = {
  'how-to-play': [{ source: require('../assets/learn/how-to-play.png'), label: 'A round: one letter and a list of categories' }],
  signing: [{ source: require('../assets/learn/signing.png'), label: 'A signer with hands and face in the camera picture' }],
  fingerspelling: [
    { source: require('../assets/learn/fingerspelling.png'), label: 'The word bear, fingerspelled letter by letter' },
    { source: require('../assets/learn/signs.png'), label: 'The word bear as a sign' },
  ],
};

const PRACTICE_STEP = LEARN_PAGES.length;
const DONE_STEP = LEARN_PAGES.length + 1;

/**
 * Learn mode: three pages, a practice round with no timer, and a closing page.
 *
 * Opened by itself on first run (see useLearnGate on the home screen) and from
 * Settings at any time (`?replay=1`). Finishing or skipping marks it done on
 * this device and, when signed in, on the profile. A replay changes nothing.
 */
export default function LearnScreen() {
  const router = useRouter();
  const { colors, stroke } = useTheme();
  const { replay } = useLocalSearchParams<{ replay?: string }>();
  const isReplay = replay === '1';
  const completeLearn = useCompleteLearn();
  const [step, setStep] = useState(0);

  const leave = useCallback(() => {
    if (!isReplay) completeLearn();
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }, [isReplay, completeLearn, router]);

  const progress = `Step ${step + 1} of ${LEARN_STEP_COUNT}`;
  const page = step < LEARN_PAGES.length ? LEARN_PAGES[step] : null;

  return (
    <Screen>
      <Text accessibilityLiveRegion="polite" style={[styles.progress, { color: colors.textMuted }]}>{progress}</Text>

      {page ? (
        <View style={styles.section}>
          <Heading>{page.title}</Heading>
          {PICTURES[page.id].map((picture) => (
            <Image
              key={picture.label}
              source={picture.source}
              accessibilityLabel={picture.label}
              resizeMode="contain"
              style={[styles.picture, { borderColor: colors.border, borderWidth: stroke, backgroundColor: colors.surface }]}
            />
          ))}
          {page.body.map((paragraph) => (
            <Body key={paragraph}>{paragraph}</Body>
          ))}
          <View style={styles.tips}>
            {page.tips.map((tip) => (
              <Body key={tip}>• {tip}</Body>
            ))}
          </View>
        </View>
      ) : null}

      {step === PRACTICE_STEP ? <Practice /> : null}

      {step === DONE_STEP ? (
        <View style={[styles.section, styles.center]}>
          <Mascot state="success" size={160} animated />
          <Heading>You are ready</Heading>
          <Body style={styles.centerText}>
            That is everything. You can open this again from Settings, under Learn to play.
          </Body>
        </View>
      ) : null}

      {step < DONE_STEP ? (
        <Button
          label={step === PRACTICE_STEP ? 'Finish practice' : 'Next'}
          onPress={() => {
            haptic('tap');
            setStep(step + 1);
          }}
        />
      ) : (
        <Button label={isReplay ? 'Done' : 'Start playing'} onPress={leave} />
      )}
      {step > 0 ? <Button label="Back" variant="secondary" onPress={() => setStep(step - 1)} /> : null}
      {step < DONE_STEP ? (
        <Button
          label={isReplay ? 'Close' : 'Skip'}
          variant="secondary"
          onPress={leave}
          hint={isReplay ? 'Closes Learn to play' : 'Skips Learn to play. You can open it later from Settings.'}
        />
      ) : null}
    </Screen>
  );
}

/** Three categories, one letter, no clock and no score. Typing and signing both work as in a real round. */
function Practice() {
  const useMockAsl = useGameStore((s) => s.settings.useMockAsl);
  const defaultInputMode = useGameStore((s) => s.settings.defaultInputMode);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [modes, setModes] = useState<Record<string, InputMode>>({});
  const [notices, setNotices] = useState<Record<string, string>>({});
  const [signingFor, setSigningFor] = useState<string | null>(null);

  const service = useMemo(() => getSignSpeakService({ useMock: useMockAsl, letter: () => PRACTICE_LETTER }), [useMockAsl]);
  const realtimeMint = useMemo(() => getRealtimeMinter({ useMock: useMockAsl }), [useMockAsl]);

  const setAnswer = useCallback((id: string, text: string) => setAnswers((a) => ({ ...a, [id]: text })), []);
  const setMode = useCallback((id: string, mode: InputMode) => {
    haptic('tap');
    setModes((m) => ({ ...m, [id]: mode }));
    setNotices((n) => (n[id] ? { ...n, [id]: '' } : n));
  }, []);

  const signingCategory = PRACTICE_CATEGORIES.find((c) => c.id === signingFor);
  const done = PRACTICE_CATEGORIES.filter((c) => checkAnswer(answers[c.id] ?? '', PRACTICE_LETTER) === 'valid').length;

  return (
    <View style={styles.section}>
      <Heading>Practice round</Heading>
      <Body>
        No timer and no score. The letter is {PRACTICE_LETTER}. Give an answer for each category, typed or signed.
      </Body>
      <Body accessibilityLiveRegion="polite" muted>
        {done} of {PRACTICE_CATEGORIES.length} answered.
      </Body>
      {PRACTICE_CATEGORIES.map((category, index) => (
        <CategoryRow
          key={category.id}
          index={index}
          category={category}
          letter={PRACTICE_LETTER}
          answer={answers[category.id] ?? ''}
          mode={modes[category.id] ?? defaultInputMode}
          notice={notices[category.id]}
          onChangeAnswer={setAnswer}
          onChangeMode={setMode}
          onRequestSign={setSigningFor}
        />
      ))}
      <AslCapture
        visible={signingCategory !== undefined}
        categoryText={signingCategory?.text ?? ''}
        letter={PRACTICE_LETTER}
        service={service}
        realtimeMint={realtimeMint}
        remainingSeconds={Number.POSITIVE_INFINITY}
        untimed
        onClose={() => setSigningFor(null)}
        onAccept={(text) => {
          if (signingCategory) setAnswer(signingCategory.id, text);
          setSigningFor(null);
        }}
        onUseKeyboard={(reason) => {
          if (signingCategory) {
            setModes((m) => ({ ...m, [signingCategory.id]: 'keyboard' }));
            if (reason) setNotices((n) => ({ ...n, [signingCategory.id]: reason }));
          }
          setSigningFor(null);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  progress: { fontSize: 15, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  section: { gap: SPACE.md },
  center: { alignItems: 'center' },
  centerText: { textAlign: 'center' },
  picture: { width: '100%', height: undefined, aspectRatio: 4 / 3, borderRadius: RADIUS },
  tips: { gap: SPACE.sm },
});
