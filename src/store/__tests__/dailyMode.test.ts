import { CATEGORY_BANK } from '@/data/categoryBank';
import { DAILY_TIMER_SECONDS, dailyRound } from '@/game';

import { useGameStore } from '../gameStore';

// These tests are about other rules, and their answers are made-up words. The word check has its own tests (words.test.ts).
jest.mock('@/game/words', () => ({ ...jest.requireActual('@/game/words'), isMadeOfKnownWords: () => true }));

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.mock factories cannot use import
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const DATE = '2026-12-23';
const round = dailyRound(DATE, CATEGORY_BANK);

describe('Daily Letter in the game store', () => {
  beforeEach(() => useGameStore.getState().abandonRound());

  it('starts straight into play with the daily timer', () => {
    useGameStore.getState().startDaily(round, DATE, true, 1_000);
    const s = useGameStore.getState();
    expect(s).toMatchObject({ mode: 'daily', dailyDate: DATE, dailyScored: true, status: 'playing', dailySubmission: null });
    expect(s.round).toBe(round);
    expect(s.endsAt).toBe(1_000 + DAILY_TIMER_SECONDS * 1000);
    expect(Object.keys(s.inputModes)).toHaveLength(round.categories.length);
  });

  it('clears answers left from an earlier round', () => {
    useGameStore.getState().startDaily(round, DATE, true);
    useGameStore.getState().setAnswer(round.categories[0].id, 'something');
    useGameStore.getState().startDaily(round, DATE, false);
    expect(useGameStore.getState().answers).toEqual({});
    expect(useGameStore.getState().dailyScored).toBe(false);
  });

  it('keeps the submission with the round and drops it when the round is abandoned', () => {
    useGameStore.getState().startDaily(round, DATE, true);
    useGameStore.getState().finishRound('player');
    useGameStore.getState().setDailySubmission({ state: 'sending' });
    expect(useGameStore.getState().dailySubmission).toEqual({ state: 'sending' });
    useGameStore.getState().abandonRound();
    expect(useGameStore.getState()).toMatchObject({ mode: 'classic', dailyDate: null, dailySubmission: null });
  });

  it('ignores a submission outside a daily round, and a classic round resets the mode', () => {
    useGameStore.getState().setDailySubmission({ state: 'sending' });
    expect(useGameStore.getState().dailySubmission).toBeNull();
    useGameStore.getState().startDaily(round, DATE, true);
    useGameStore.getState().prepareRound();
    expect(useGameStore.getState()).toMatchObject({ mode: 'classic', status: 'setup', dailyDate: null });
  });
});
