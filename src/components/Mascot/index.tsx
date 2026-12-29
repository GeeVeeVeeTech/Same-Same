import { useEffect, useRef, useState } from 'react';
import { Image, StyleSheet, View, type ImageSourcePropType, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { useReduceMotion } from '@/hooks/useReduceMotion';

import { MASCOT_IMAGES } from './mascotImages';
import { MASCOT_LABELS, type MascotState } from './mascotState';

export * from './mascotState';
export * from './phrases';
export { MascotWatermark } from './MascotWatermark';
export { MENU_MARLEY, MENU_SILHOUETTE } from './menuArt';

interface MascotProps {
  state: MascotState;
  /** Width and height in dp. */
  size?: number;
  /** Bob, bounce, shake and pulse. Off, or with OS reduce-motion on, the image just swaps. */
  animated?: boolean;
  /** Shown instead of the state's own picture. For screens that stay in one state. */
  image?: ImageSourcePropType;
  style?: StyleProp<ViewStyle>;
}

const CROSSFADE_MS = 150;

/**
 * Marley, the mascot: one illustration per state.
 * Motion per state: idle bobs slowly, success bounces, retry shakes, alert pulses.
 */
export function Mascot({ state, size = 96, animated = false, image, style }: MascotProps) {
  const reduceMotion = useReduceMotion();
  const moving = animated && !reduceMotion;

  // Keep the outgoing image for the crossfade. Adjusting state during render is the
  // React-recommended way to derive it from a changed prop.
  const [layers, setLayers] = useState<{ current: MascotState; previous: MascotState | null }>({
    current: state,
    previous: null,
  });
  if (layers.current !== state) setLayers({ current: state, previous: layers.current });

  const shown = layers.current;

  const fade = useSharedValue(1);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const scale = useSharedValue(1);

  // Crossfade only when the state changes, never on first mount.
  const lastShown = useRef(shown);
  useEffect(() => {
    if (lastShown.current === shown) return;
    lastShown.current = shown;
    if (reduceMotion) {
      fade.value = 1;
      return;
    }
    fade.value = 0;
    fade.value = withTiming(1, { duration: CROSSFADE_MS });
    // Safety net: if the animation is interrupted, still end fully visible.
    const settle = setTimeout(() => {
      fade.value = 1;
    }, CROSSFADE_MS + 100);
    return () => clearTimeout(settle);
  }, [shown, reduceMotion, fade]);

  useEffect(() => {
    cancelAnimation(x);
    cancelAnimation(y);
    cancelAnimation(scale);
    x.value = 0;
    y.value = 0;
    scale.value = 1;
    if (!moving) return;

    if (state === 'idle') {
      const half = { duration: 1400, easing: Easing.inOut(Easing.sin) };
      y.value = withRepeat(withSequence(withTiming(-size * 0.03, half), withTiming(0, half)), -1);
    } else if (state === 'success') {
      y.value = withSequence(
        withTiming(-size * 0.14, { duration: 160, easing: Easing.out(Easing.quad) }),
        withSpring(0, { damping: 7, stiffness: 220 }),
      );
    } else if (state === 'retry') {
      const d = size * 0.05;
      const step = { duration: 60 };
      x.value = withSequence(
        withTiming(-d, step), withTiming(d, step), withTiming(-d, step), withTiming(d, step), withTiming(0, step),
      );
    } else if (state === 'alert') {
      const beat = { duration: 170 };
      scale.value = withRepeat(withSequence(withTiming(1.1, beat), withTiming(1, beat)), 3);
    }
    return () => {
      cancelAnimation(x);
      cancelAnimation(y);
      cancelAnimation(scale);
    };
  }, [state, moving, size, x, y, scale]);

  const motionStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }, { translateY: y.value }, { scale: scale.value }],
  }));
  const inStyle = useAnimatedStyle(() => ({ opacity: fade.value }));
  const outStyle = useAnimatedStyle(() => ({ opacity: 1 - fade.value }));

  const box = { width: size, height: size };

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={MASCOT_LABELS[state]}
      accessibilityLiveRegion="polite"
      style={[box, style]}>
      {reduceMotion ? (
        <Image source={image ?? MASCOT_IMAGES[state]} style={box} resizeMode="contain" />
      ) : (
        <Animated.View style={[box, motionStyle]}>
          {layers.previous && layers.previous !== layers.current ? (
            <Animated.Image source={MASCOT_IMAGES[layers.previous]} style={[styles.layer, box, outStyle]} resizeMode="contain" />
          ) : null}
          <Animated.Image source={image ?? MASCOT_IMAGES[layers.current]} style={[styles.layer, box, inStyle]} resizeMode="contain" />
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  layer: { position: 'absolute', left: 0, top: 0 },
});
