import { createMockSignSpeak } from '@/services/signSpeakMock';

import { DEFAULT_SETTINGS, useGameStore } from '../gameStore';

// These tests are about other rules, and their answers are made-up words. The word check has its own tests (words.test.ts).
jest.mock('@/game/words', () => ({ ...jest.requireActual('@/game/words'), isMadeOfKnownWords: () => true }));

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.mock factories cannot use import
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const state = () => useGameStore.getState();

beforeEach(() => {
  state().abandonRound();
  state().resetSettings();
});

describe('game store', () => {
  it('plays a full round with keyboard and mocked ASL answers', async () => {
    state().prepareRound();
    expect(state().status).toBe('setup');
    const round = state().round!;
    expect(round.categories).toHaveLength(12);

    state().startRound(1_000);
    expect(state().status).toBe('playing');
    expect(state().endsAt).toBe(1_000 + 180_000);

    const [first, second, third] = round.categories;
    const letter = round.letter;

    // Keyboard answer.
    state().setAnswer(first.id, `${letter.toLowerCase()}anana`);

    // ASL answer: recognized by the mock, then accepted by the player.
    state().setInputMode(second.id, 'asl');
    const asl = createMockSignSpeak({ nextText: () => `${letter}ear`, delayMs: 0 });
    const recognized = await asl.recognize({ uri: 'file:///clip.mp4' });
    state().setAnswer(second.id, recognized.text);

    // Wrong letter scores nothing.
    state().setAnswer(third.id, letter === 'A' ? 'Bear' : 'Apple');

    state().finishRound('time-up');
    expect(state().status).toBe('finished');
    expect(state().finishReason).toBe('time-up');
    expect(state().result?.total).toBe(2);
    expect(state().result?.answers.map((a) => a.status).slice(0, 4)).toEqual(['valid', 'valid', 'wrong-letter', 'empty']);
  });

  it('uses the configured timer and default input mode', () => {
    state().updateSettings({ timerSeconds: 60, defaultInputMode: 'asl' });
    state().prepareRound();
    state().startRound(0);
    expect(state().endsAt).toBe(60_000);
    expect(Object.values(state().inputModes).every((m) => m === 'asl')).toBe(true);
  });

  it('only rolls letters that are in play', () => {
    const allButQ = 'ABCDEFGHIJKLMNOPRSTUVWXYZ'.split('');
    state().updateSettings({ excludedLetters: allButQ });
    state().prepareRound();
    expect(state().round?.letter).toBe('Q');
    state().rerollLetter();
    expect(state().round?.letter).toBe('Q');
  });

  it('ignores answers and finishing outside a round', () => {
    state().setAnswer('animals', 'Bear');
    state().finishRound('player');
    expect(state().answers).toEqual({});
    expect(state().result).toBeNull();
    expect(state().settings).toEqual(DEFAULT_SETTINGS);
  });

  it('reports an error instead of a round when the category bank is too small', () => {
    state().prepareRound([{ id: 'animals', text: 'Animals' }]);
    expect(state().round).toBeNull();
    expect(state().roundError).toMatch(/not enough categories/i);
    state().prepareRound();
    expect(state().roundError).toBeNull();
    expect(state().round).not.toBeNull();
  });

  it('pauses the timer while the player signs and resumes with the same time left', () => {
    state().prepareRound();
    state().startRound(0);
    state().pauseTimer(30_000);
    expect(state().endsAt).toBeNull();
    expect(state().pausedRemainingMs).toBe(150_000);

    // A second pause, or a long wait, changes nothing.
    state().pauseTimer(90_000);
    expect(state().pausedRemainingMs).toBe(150_000);

    state().resumeTimer(100_000);
    expect(state().endsAt).toBe(250_000);
    expect(state().pausedRemainingMs).toBeNull();

    // Resuming when not paused is a no-op.
    state().resumeTimer(999_000);
    expect(state().endsAt).toBe(250_000);
  });
});

describe('Learn mode mark', () => {
  it('is set once, survives a settings reset and is saved with the settings', () => {
    useGameStore.setState({ learnCompletedAt: null });
    state().setLearnCompleted('2026-12-01T10:00:00.000Z');
    state().setLearnCompleted('2026-12-20T10:00:00.000Z');
    expect(state().learnCompletedAt).toBe('2026-12-01T10:00:00.000Z');

    state().resetSettings();
    expect(state().learnCompletedAt).toBe('2026-12-01T10:00:00.000Z');

    const saved = useGameStore.persist.getOptions().partialize?.(state()) as { learnCompletedAt?: string | null };
    expect(saved.learnCompletedAt).toBe('2026-12-01T10:00:00.000Z');
    useGameStore.setState({ learnCompletedAt: null });
  });
});
