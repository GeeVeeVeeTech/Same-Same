import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { Appearance } from '@/appearance';
import { CATEGORY_BANK } from '@/data/categoryBank';
import {
  DEFAULT_ROUND_CONFIG,
  EMPTY_ANSWER_LOG,
  basicScorer,
  beginTurn,
  createPassAndPlay,
  createRound,
  finishTurn,
  recordAnswer,
  recordSignMiss,
  rerollCategories,
  rerollLetter,
  scoreSolo,
  toggleExcludedLetter,
  type AnswerLog,
  type AnswerSheet,
  type AnswerSource,
  type Category,
  type InputMode,
  type PassAndPlayState,
  type PlayerScore,
  type Round,
  type RoundConfig,
  type Scorer,
} from '@/game';
import type { DailyOutcome } from '@/services/daily';

export interface Settings extends RoundConfig {
  defaultInputMode: InputMode;
  hapticsEnabled: boolean;
  /** Light, dark, or the same as the device. */
  appearance: Appearance;
  /** Force the high-contrast palette. The system setting is honoured either way. */
  highContrast: boolean;
  /** Show text in Lexend, a font made to be easier to read. */
  easyReadFont: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  ...DEFAULT_ROUND_CONFIG,
  defaultInputMode: 'keyboard',
  hapticsEnabled: true,
  appearance: 'system',
  highContrast: false,
  easyReadFont: false,
};

export type RoundStatus = 'idle' | 'setup' | 'playing' | 'finished';
export type FinishReason = 'time-up' | 'player';
/**
 * `daily`: the Daily Letter, where everyone gets the same letter and categories.
 * `pass`: one player's turn in a pass and play game on this phone.
 * `match`: the player's round in a turn-based match; the server scores it.
 */
export type GameMode = 'classic' | 'daily' | 'pass' | 'match';

/** Where sending a finished Daily Letter round to the server stands. Null: not sent. */
export type DailySubmission =
  | { state: 'sending' }
  | { state: 'done'; outcome: DailyOutcome }
  | { state: 'failed'; code: string; message: string };

interface GameState {
  settings: Settings;
  /** When Learn mode was finished or skipped on this device. Null until then. Not a setting: Reset keeps it. */
  learnCompletedAt: string | null;
  status: RoundStatus;
  round: Round | null;
  answers: AnswerSheet;
  /** How and in what order the answers were given. Drives the sign streak. */
  answerLog: AnswerLog;
  inputModes: Record<string, InputMode>;
  /** Wall-clock time (ms) the round ends. Set when play starts. */
  endsAt: number | null;
  /** Milliseconds left while the timer is paused (the player is signing). Null when running. */
  pausedRemainingMs: number | null;
  finishReason: FinishReason | null;
  result: PlayerScore | null;
  /** Why a round could not be dealt (e.g. the category bank is too small). */
  roundError: string | null;
  mode: GameMode;
  /** Daily Letter only: the UTC date being played, and whether this play counts (one scored play a day). */
  dailyDate: string | null;
  dailyScored: boolean;
  dailySubmission: DailySubmission | null;
  /** Pass and play: the whole game, across every player's turn. Null when none is going. */
  passGame: PassAndPlayState | null;
  /** Turn-based match: the match the round in play belongs to. */
  matchId: string | null;

  updateSettings: (patch: Partial<Settings>) => void;
  toggleLetter: (letter: string) => void;
  resetSettings: () => void;
  setLearnCompleted: (at: string) => void;

  /** Deals a new round. `bank` is injectable for tests. */
  prepareRound: (bank?: readonly Category[]) => void;
  rerollLetter: () => void;
  rerollCategories: () => void;
  startRound: (now?: number) => void;
  /** Starts the Daily Letter round at once: no setup step, nothing to re-roll. */
  startDaily: (round: Round, date: string, scored: boolean, now?: number) => void;
  setDailySubmission: (submission: DailySubmission | null) => void;
  /** Pass and play: deals one round for these players. The first handoff comes next. `bank` is injectable for tests. */
  startPassGame: (names: readonly string[], bank?: readonly Category[]) => void;
  /** Pass and play: the player being handed the phone starts their round. */
  startPassTurn: (now?: number) => void;
  /** Turn-based match: starts the player's round with the time the server says is left. */
  startMatchRound: (round: Round, matchId: string, secondsLeft: number, now?: number) => void;
  /** `source` says how the answer was given. Typing is the default. */
  setAnswer: (categoryId: string, text: string, source?: AnswerSource) => void;
  /** A signing attempt for the category ended without an answer (a rejected read, or Redo). */
  noteSignMiss: (categoryId: string) => void;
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
  answerLog: EMPTY_ANSWER_LOG,
  inputModes: {},
  endsAt: null,
  pausedRemainingMs: null,
  finishReason: null,
  result: null,
  roundError: null,
  mode: 'classic' as GameMode,
  dailyDate: null,
  dailyScored: false,
  dailySubmission: null as DailySubmission | null,
  passGame: null as PassAndPlayState | null,
  matchId: null as string | null,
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
          answerLog: EMPTY_ANSWER_LOG,
          inputModes: Object.fromEntries(timed.categories.map((c) => [c.id, settings.defaultInputMode])),
          endsAt: now + timed.timerSeconds * 1000,
          pausedRemainingMs: null,
          finishReason: null,
          result: null,
        });
      },
      startDaily: (round, date, scored, now = Date.now()) =>
        set((s) => ({
          ...CLEARED,
          mode: 'daily',
          dailyDate: date,
          dailyScored: scored,
          round,
          status: 'playing',
          inputModes: Object.fromEntries(round.categories.map((c) => [c.id, s.settings.defaultInputMode])),
          endsAt: now + round.timerSeconds * 1000,
        })),
      setDailySubmission: (dailySubmission) => set((s) => (s.mode === 'daily' ? { dailySubmission } : {})),
      startPassGame: (names, bank = CATEGORY_BANK) =>
        set((s) => {
          try {
            return { ...CLEARED, passGame: createPassAndPlay(createRound(s.settings, bank), names) };
          } catch {
            return { ...CLEARED, roundError: 'The game could not be started. It needs 2 to 4 players.' };
          }
        }),
      startPassTurn: (now = Date.now()) => {
        const { passGame, settings } = get();
        if (!passGame || passGame.phase !== 'handoff') return;
        const { round } = passGame;
        set({
          ...CLEARED,
          mode: 'pass',
          passGame: beginTurn(passGame),
          round,
          status: 'playing',
          inputModes: Object.fromEntries(round.categories.map((c) => [c.id, settings.defaultInputMode])),
          endsAt: now + round.timerSeconds * 1000,
        });
      },
      startMatchRound: (round, matchId, secondsLeft, now = Date.now()) =>
        set((s) => ({
          ...CLEARED,
          mode: 'match',
          matchId,
          round,
          status: 'playing',
          inputModes: Object.fromEntries(round.categories.map((c) => [c.id, s.settings.defaultInputMode])),
          endsAt: now + Math.max(0, secondsLeft) * 1000,
        })),
      setAnswer: (categoryId, text, source = 'typed') =>
        set((s) =>
          s.status === 'playing'
            ? { answers: { ...s.answers, [categoryId]: text }, answerLog: recordAnswer(s.answerLog, categoryId, text, source) }
            : {},
        ),
      noteSignMiss: (categoryId) =>
        set((s) => (s.status === 'playing' ? { answerLog: recordSignMiss(s.answerLog, categoryId) } : {})),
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
        const { round, answers, status, mode, passGame } = get();
        if (!round || status !== 'playing') return;
        set({
          status: 'finished',
          finishReason: reason,
          endsAt: null,
          pausedRemainingMs: null,
          result: scoreSolo(round, answers, scorer),
          // Pass and play: the turn's answers go into the game, and the next handoff (or the results) follows.
          ...(mode === 'pass' && passGame ? { passGame: finishTurn(passGame, answers) } : {}),
        });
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
