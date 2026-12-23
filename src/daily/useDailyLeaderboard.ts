import { useCallback, useEffect, useState } from 'react';

import { fetchDailyLeaderboard, type DailyLeaderboard, type LeaderboardDay } from '@/services/daily';
import type { ApiResult } from '@/services/api';

/**
 * Loads a day's leaderboard while `enabled` (a player is signed in).
 * `result` is null while loading; `reload` asks again.
 */
export function useDailyLeaderboard(day: LeaderboardDay, enabled: boolean) {
  const [attempt, setAttempt] = useState(0);
  const key = `${day}:${attempt}`;
  const [loaded, setLoaded] = useState<{ key: string; result: ApiResult<DailyLeaderboard> } | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    void fetchDailyLeaderboard(day).then((result) => {
      if (alive) setLoaded({ key, result });
    });
    return () => {
      alive = false;
    };
  }, [day, enabled, key]);

  const result = enabled && loaded?.key === key ? loaded.result : null;
  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  return { result, loading: enabled && result === null, reload };
}
