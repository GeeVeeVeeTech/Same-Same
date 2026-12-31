import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';

import { boneProgress } from '@/game/boneProgress';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { scaled, useTheme } from '@/theme';

import { BoneArt } from './BoneArt';
import { Mascot, type MascotState } from './Mascot';

/** Marley's size before tablet scaling, which Mascot applies itself. */
const MARLEY_SIZE = 60;
const MARLEY = scaled(MARLEY_SIZE);
const BONE = { width: scaled(52), height: scaled(26) };
/** Marley starts centred under the round letter (72 wide). */
const START = scaled(6);
/** How long Marley takes to jump, eat the bone and chew. Play waits this long before the "Time's up!" pop-up. */
export const EAT_MS = 1300;
const JUMP = -scaled(18);
const LIFT = -scaled(13);

interface BoneTimerProps {
  totalSeconds: number;
  remainingSeconds: number;
  /** Milliseconds between changes of remainingSeconds. A real clock changes once a second; a sped-up demo, more often. */
  tickMs?: number;
  /** Time is up: Marley jumps on the bone and eats it. */
  eating: boolean;
  mascot: MascotState;
}

/**
 * The round's time as a walk: Marley goes from under the letter to a bone at the end of the line, and
 * is there when time is up. She is a still picture that slides at a steady speed. It repeats what Timer says, so screen readers get Marley but not the bone.
 */
export function BoneTimer({ totalSeconds, remainingSeconds, tickMs = 1000, eating, mascot }: BoneTimerProps) {
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  const [width, setWidth] = useState(0);
  const target = boneProgress(totalSeconds, remainingSeconds);
  const first = useRef(true);

  const along = useSharedValue(target);
  /** 0: beside the bone. 1: over it. */
  const pounce = useSharedValue(0);
  const jump = useSharedValue(0);
  const chew = useSharedValue(1);
  /** 0: on the ground. 1: in Marley's mouth. */
  const lifted = useSharedValue(0);
  const gone = useSharedValue(0);

  // A glide to each new place that lasts until the next change makes that one steady movement.
  useEffect(() => {
    const glide = !first.current && !reduceMotion;
    first.current = false;
    along.value = glide ? withTiming(target, { duration: eating ? 120 : tickMs, easing: Easing.linear }) : target;
  }, [target, tickMs, eating, reduceMotion, along]);

  useEffect(() => {
    if (!eating) {
      pounce.value = 0;
      jump.value = 0;
      chew.value = 1;
      lifted.value = 0;
      gone.value = 0;
      return;
    }
    const half = 230;
    pounce.value = withDelay(120, withTiming(1, { duration: half * 2 }));
    jump.value = withDelay(120, withSequence(
      withTiming(1, { duration: half, easing: Easing.out(Easing.quad) }),
      withTiming(0, { duration: half, easing: Easing.in(Easing.quad) }),
    ));
    lifted.value = withDelay(430, withTiming(1, { duration: 170 }));
    chew.value = withDelay(640, withRepeat(withSequence(withTiming(0.9, { duration: 90 }), withTiming(1, { duration: 90 })), 3));
    gone.value = withDelay(680, withTiming(1, { duration: 420 }));
  }, [eating, pounce, jump, chew, lifted, gone]);

  const boneLeft = width - BONE.width;
  // Marley's picture has empty space at its sides, so it may overlap the bone's box a little.
  const travel = Math.max(0, boneLeft - MARLEY + scaled(6) - START);
  const over = boneLeft + BONE.width / 2 - MARLEY / 2 - (START + travel);
  const marleyStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: START + along.value * travel + pounce.value * over },
      { translateY: JUMP * jump.value },
      { scaleY: chew.value },
    ],
  }));
  const boneStyle = useAnimatedStyle(() => ({
    opacity: gone.value < 0.95 ? 1 : 0,
    transform: [{ translateY: LIFT * lifted.value }, { scale: (1 - 0.4 * lifted.value) * (1 - 0.8 * gone.value) }],
  }));

  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} pointerEvents="none" style={styles.lane}>
      <View style={[styles.ground, { backgroundColor: colors.textOnHill }]} />
      {width > 0 ? (
        <>
          <Animated.View style={[styles.marley, marleyStyle]}>
            <Mascot state={eating ? 'success' : mascot} size={MARLEY_SIZE} />
          </Animated.View>
          <Animated.View
            aria-hidden
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={[styles.bone, boneStyle]}>
            <BoneArt />
          </Animated.View>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  lane: { height: MARLEY + 4 },
  ground: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 3, borderRadius: 2, opacity: 0.45 },
  // She squashes toward the ground when she chews.
  marley: { position: 'absolute', left: 0, bottom: 2, transformOrigin: 'bottom' },
  bone: { position: 'absolute', right: 0, bottom: 3, ...BONE },
});
