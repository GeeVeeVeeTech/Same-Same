import { DEFAULT_CATEGORY_COUNT, pickCategories } from './categories';
import { DEFAULT_EXCLUDED_LETTERS, pickLetter } from './letters';
import type { Category, Rng, Round, RoundConfig } from './types';

export const DEFAULT_TIMER_SECONDS = 180;
export const TIMER_OPTIONS_SECONDS: readonly number[] = [60, 90, 120, 180, 240, 300];

export const DEFAULT_ROUND_CONFIG: RoundConfig = {
  timerSeconds: DEFAULT_TIMER_SECONDS,
  categoryCount: DEFAULT_CATEGORY_COUNT,
  excludedLetters: [...DEFAULT_EXCLUDED_LETTERS],
};

export function createRound(config: RoundConfig, bank: readonly Category[], rng: Rng = Math.random): Round {
  const letter = pickLetter(config.excludedLetters, rng);
  const categories = pickCategories(bank, config.categoryCount, rng);
  return {
    id: `round-${Math.floor(rng() * 1e9).toString(36)}`,
    letter,
    categories,
    timerSeconds: config.timerSeconds,
  };
}

export function rerollLetter(round: Round, config: RoundConfig, rng: Rng = Math.random): Round {
  return { ...round, letter: pickLetter(config.excludedLetters, rng, round.letter) };
}

export function rerollCategories(
  round: Round,
  config: RoundConfig,
  bank: readonly Category[],
  rng: Rng = Math.random,
): Round {
  return { ...round, categories: pickCategories(bank, config.categoryCount, rng) };
}
