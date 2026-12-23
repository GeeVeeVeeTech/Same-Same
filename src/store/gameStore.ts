import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { CATEGORY_BANK } from '@/data/categoryBank';
import {
  DEFAULT_ROUND_CONFIG,
  basicScorer,
  createRound,
  rerollCategories,
  rerollLetter,
  scoreSolo,
  toggleExcludedLetter,
  type AnswerSheet,
  type Category,
  type InputMode,
  type PlayerScore,
  type Round,
  type RoundConfig,
  type Scorer,
} from '@/game';

export interface Settings extends RoundConfig {
  defaultInputMode: InputMode;
  /** Use the mock Sign-Speak recognition service even when a Sign-Speak key is configured. */
  useMockAsl: boolean;
  hapticsEnabled: boolean;
  /** Force the high-contrast palette. The system setting is honoured either way. */
  highContrast: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  ...DEFAULT_ROUND_CONFIG,
  defaultInputMode: 'keyboard',
  useMockAsl: false,
  hapticsEnabled: true,
  highContrast: false,
};

export type RoundStatus = 'idle' | 'setup' | 'playing' | 'finished';
export type FinishReason = 'time-up' | 'player';

interface GameState {
  settings: Settings;
  /** When Learn mode was finished or skipped on this device. Null until then. Not a setting: Reset keeps it. */
  learnCompletedAt: string | null;
  status: RoundStatus;
  round: Round | null;
  answers: AnswerSheet;
  inputModes: Record<string, InputMode>;
  /** Wall-clock time (ms) the round ends. Set when play starts. */
  endsAt: number | null;
  /** Milliseconds left while the timer is paused (the player is signing). Null when running. */
  pausedRemainingMs: number | null;
  finishReason: FinishReason | null;
  result: PlayerScore | null;
  /** Why a round could not be dealt (e.g. the category bank is too small). */
  roundError: string | null;

  updateSettings: (patch: Partial<Settings>) => void;
  toggleLetter: (letter: string) => void;
  resetSettings: () => void;
  setLearnCompleted: (at: string) => void;

  /** Deals a new round. `bank` is injectable for tests. */
  prepareRound: (bank?: readonly Category[]) => void;
  rerollLetter: () => void;
  rerollCategories: () => void;
  startRound: (now?: number) => void;
  setAnswer: (categoryId: string, text: string) => void;
  setInputMode: (categoryId: string, mode: InputMode) => void;
  /** Stops the clock, e.g. while the player signs an answer. */
  pauseTimer: (now?: number) => void;
  resumeTimer: (now?: number) => void;
  finishRound: (reason: FinishReason) => void;
  abandonRound: () => void;
}

/** Swap this to change the rules (e.g. duplicate cancellation in multiplayer). */
const scorer: Scorer = basicScorer;

const CLEARED = {
  status: 'idle' as RoundStatus,
  round: null,
  answers: {},
  inputModes: {},
  endsAt: null,
  pausedRemainingMs: null,
  finishReason: null,
  result: null,
  roundError: null,
};

export const useGameStore = create<GameState>()(
  persist(
    (set, get) => ({
      settings: DEFAULT_SETTINGS,
      learnCompletedAt: null,
      ...CLEARED,

      updateSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
      toggleLetter: (letter) =>
        set((s) => ({
          settings: { ...s.settings, excludedLetters: toggleExcludedLetter(s.settings.excludedLetters, letter) },
        })),
      resetSettings: () => set({ settings: DEFAULT_SETTINGS }),
      setLearnCompleted: (at) => set((s) => (s.learnCompletedAt === null ? { learnCompletedAt: at } : {})),

      prepareRound: (bank = CATEGORY_BANK) =>
        set((s) => {
          try {
            return { ...CLEARED, status: 'setup', round: createRound(s.settings, bank) };
          } catch {
            return { ...CLEARED, status: 'setup', roundError: 'There are not enough categories to deal a round.' };
          }
        }),
      rerollLetter: () =>
        set((s) => (s.round && s.status === 'setup' ? { round: rerollLetter(s.round, s.settings) } : {})),
      rerollCategories: () =>
        set((s) =>
          s.round && s.status === 'setup' ? { round: rerollCategories(s.round, s.settings, CATEGORY_BANK) } : {},
        ),
      startRound: (now = Date.now()) => {
        const { round, settings, status } = get();
        if (!round || status !== 'setup') return;
        const timed: Round = { ...round, timerSeconds: settings.timerSeconds };
        set({
          round: timed,
          status: 'playing',
          answers: {},
          inputModes: Object.fromEntries(timed.categories.map((c) => [c.id, settings.defaultInputMode])),
          endsAt: now + timed.timerSeconds * 1000,
          pausedRemainingMs: null,
          finishReason: null,
          result: null,
        });
      },
      setAnswer: (categoryId, text) =>
        set((s) => (s.status === 'playing' ? { answers: { ...s.answers, [categoryId]: text } } : {})),
      setInputMode: (categoryId, mode) =>
        set((s) => ({ inputModes: { ...s.inputModes, [categoryId]: mode } })),
      pauseTimer: (now = Date.now()) =>
        set((s) =>
          s.status === 'playing' && s.endsAt !== null
            ? { pausedRemainingMs: Math.max(0, s.endsAt - now), endsAt: null }
            : {},
        ),
      resumeTimer: (now = Date.now()) =>
        set((s) =>
          s.status === 'playing' && s.pausedRemainingMs !== null
            ? { endsAt: now + s.pausedRemainingMs, pausedRemainingMs: null }
            : {},
        ),
      finishRound: (reason) => {
        const { round, answers, status } = get();
        if (!round || status !== 'playing') return;
        set({ status: 'finished', finishReason: reason, endsAt: null, pausedRemainingMs: null, result: scoreSolo(round, answers, scorer) });
      },
      abandonRound: () => set({ ...CLEARED }),
    }),
    {
      name: 'same-same/settings/v1',
      storage: createJSONStorage(() => AsyncStorage),
      // Settings and the Learn mode mark survive a restart; a round in progress does not.
      partialize: (s) => ({ settings: s.settings, learnCompletedAt: s.learnCompletedAt }),
      merge: (persisted, current) => ({
        ...current,
        settings: { ...DEFAULT_SETTINGS, ...((persisted as Partial<GameState> | undefined)?.settings ?? {}) },
        learnCompletedAt: (persisted as Partial<GameState> | undefined)?.learnCompletedAt ?? null,
      }),
    },
  ),
);
