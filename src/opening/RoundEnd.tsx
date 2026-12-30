import { usePathname } from 'expo-router';
import { Component, useCallback, useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@/auth';
import { mascotForScore } from '@/components/Mascot';
import type { Round } from '@/game';
import { useGameStore } from '@/store/gameStore';

import RoundEndScene from './RoundEndScene';

/** The scene lasts about 5 seconds. If it has not finished by now it could not be drawn, so show the results. */
const GIVE_UP_MS = 12000;

/** If the scene cannot be drawn, go straight to the results. */
class Fallback extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** The finished round's points out of its maximum. Null until there is a score. */
function useFinalScore(): { round: Round; total: number } | null {
  const { status: signIn } = useAuth();
  const status = useGameStore((s) => s.status);
  const round = useGameStore((s) => s.round);
  const result = useGameStore((s) => s.result);
  const sent = useGameStore((s) => s.mode === 'daily' && s.dailyScored) && signIn === 'signed-in';
  const submission = useGameStore((s) => s.dailySubmission);
  if (status !== 'finished' || !round || !result) return null;
  if (!sent) return { round, total: result.total };
  // The server scores a Daily Letter play, so wait for its answer.
  return submission?.state === 'done' ? { round, total: submission.outcome.answers.filter((a) => a.accepted).length } : null;
}

/**
 * Shown once over Results after each round: Marley signs "Congratulations" for a good score and
 * "Nice try" for any other (mascotForScore decides). It closes by itself, or with a tap.
 */
export function RoundEnd({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const easyRead = useGameStore((s) => s.settings.easyReadFont);
  const score = useFinalScore();
  const [seen, setSeen] = useState<Round | null>(null);
  const round = score?.round ?? null;
  const open = pathname === '/results' && score !== null && round !== seen;
  const close = useCallback(() => setSeen(round), [round]);
  const onDone = useCallback(async () => setSeen(round), [round]);

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(close, GIVE_UP_MS);
    return () => clearTimeout(timer);
  }, [open, close]);

  return (
    <View style={styles.fill}>
      <View
        style={styles.fill}
        aria-hidden={open}
        accessibilityElementsHidden={open}
        importantForAccessibility={open ? 'no-hide-descendants' : 'auto'}>
        {children}
      </View>
      {open ? (
        <Animated.View entering={FadeIn.duration(200)} exiting={FadeOut.duration(300)} style={styles.cover}>
          <Fallback onError={close}>
            <RoundEndScene
              say={mascotForScore(score.total, score.round.categories.length) === 'success' ? 'congrats' : 'niceTry'}
              top={insets.top}
              bottom={insets.bottom}
              onDone={onDone}
              easyRead={easyRead}
              dom={{ scrollEnabled: false, contentInsetAdjustmentBehavior: 'never', style: styles.fill }}
            />
          </Fallback>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  cover: { ...StyleSheet.absoluteFill, backgroundColor: '#8fbfdc' },
});
