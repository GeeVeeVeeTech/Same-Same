import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { crossedWarningMark, secondsRemaining } from '@/game';

interface CountdownOptions {
  /** Wall-clock end time in ms, or null when no round is running. */
  endsAt: number | null;
  onWarning?: (markSeconds: number) => void;
  onDone?: () => void;
}

/** Seconds left until `endsAt`. Recomputes from the clock, so it survives backgrounding. */
export function useCountdown({ endsAt, onWarning, onDone }: CountdownOptions): number {
  const [remaining, setRemaining] = useState(() => (endsAt ? secondsRemaining(endsAt, Date.now()) : 0));
  const callbacks = useRef({ onWarning, onDone });
  useEffect(() => {
    callbacks.current = { onWarning, onDone };
  });

  useEffect(() => {
    if (!endsAt) return;
    let previous = secondsRemaining(endsAt, Date.now());
    let finished = false;
    let first = true;

    const tick = () => {
      if (finished) return;
      const current = secondsRemaining(endsAt, Date.now());
      if (current === previous && !first) return;
      first = false;
      const mark = crossedWarningMark(previous, current);
      previous = current;
      setRemaining(current);
      if (mark !== null) callbacks.current.onWarning?.(mark);
      if (current <= 0) {
        finished = true;
        callbacks.current.onDone?.();
      }
    };

    const interval = setInterval(tick, 250);
    const sub = AppState.addEventListener('change', (state) => state === 'active' && tick());
    if (previous <= 0) {
      finished = true;
      callbacks.current.onDone?.();
    }
    return () => {
      clearInterval(interval);
      sub.remove();
    };
  }, [endsAt]);

  return remaining;
}
