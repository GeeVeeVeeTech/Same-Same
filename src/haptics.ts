import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

import { useGameStore } from '@/store/gameStore';

type Cue = 'tap' | 'warning' | 'critical' | 'round-end' | 'success' | 'error';

/**
 * Haptic cues. They only ever back up something that is also shown on screen:
 * the app has no audio cues and never depends on haptics alone.
 */
export function haptic(cue: Cue): void {
  if (Platform.OS === 'web' || !useGameStore.getState().settings.hapticsEnabled) return;
  const run = (): Promise<void> => {
    switch (cue) {
      case 'tap':
        return Haptics.selectionAsync();
      case 'warning':
        return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      case 'critical':
        return Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
      case 'round-end':
      case 'error':
        return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      case 'success':
        return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
  };
  run().catch(() => {});
}
