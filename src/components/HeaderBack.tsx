import { useRouter } from 'expo-router';
import { useCallback } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { confirm } from '@/confirm';
import { useGameStore, type GameMode } from '@/store/gameStore';
import { SPACE, TOUCH, scaled, useTheme } from '@/theme';

import { Text } from './Text';

/** Clears the round and goes to the main menu. */
function useLeaveRound(): () => void {
  const router = useRouter();
  const abandonRound = useGameStore((s) => s.abandonRound);
  return useCallback(() => {
    router.dismissTo('/');
    abandonRound();
  }, [router, abandonRound]);
}

/** What forfeiting costs, which depends on the kind of round. */
function forfeitWarning(mode: GameMode): string {
  if (mode === 'pass') return 'This ends the game for every player. Nobody\'s answers will be scored.';
  if (mode === 'match') return 'Your answers so far will be lost, and the clock for this match keeps running.';
  return 'Your answers will not be scored.';
}

/** For Play: asks, then forfeits the round (it is not scored) and goes to the main menu. */
export function useForfeitRound(): () => void {
  const leaveRound = useLeaveRound();
  return useCallback(() => {
    confirm('Forfeit this round?', forfeitWarning(useGameStore.getState().mode), 'Forfeit', () => {
      // The clock runs while this is open. If the round ended meanwhile, keep its result.
      if (useGameStore.getState().status === 'playing') leaveRound();
    });
  }, [leaveRound]);
}

function BackButton({ label, onPress }: { label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
      <Text maxFontSizeMultiplier={1.4} style={[styles.label, { color: colors.text }]}>
        ‹ Back
      </Text>
    </Pressable>
  );
}

/** Header back button: the previous screen, or the main menu when there is none (e.g. a reload on web). */
export function HeaderBack() {
  const router = useRouter();
  return <BackButton label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />;
}

/** Header back button for Play. */
export function HeaderForfeit() {
  return <BackButton label="Back to the main menu. Forfeits this round" onPress={useForfeitRound()} />;
}

/** Header back button for Results: the main menu, not the round that is over. */
export function HeaderLeaveResults() {
  return <BackButton label="Back to the main menu" onPress={useLeaveRound()} />;
}

const styles = StyleSheet.create({
  button: { minHeight: scaled(44), minWidth: TOUCH, justifyContent: 'center', paddingHorizontal: SPACE.sm, marginRight: SPACE.sm },
  label: { fontSize: 18, fontWeight: '700' },
  pressed: { opacity: 0.6 },
});
