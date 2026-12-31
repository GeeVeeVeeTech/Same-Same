/**
 * Checking a whole answer sheet: every answer on its own (answers.ts), plus the
 * Scattergories rule that the same answer cannot be given more than once in a
 * round ("Gary" for a boy's name and again for a city).
 *
 * The first one in the round's category order counts and the later ones do
 * not. It is the category order, and not the order they were given in, so that
 * the app and the server always pick the same one.
 */
import { checkAnswer, type AnswerStatus } from './answers';
import { answerKey } from './rarity';
import type { AnswerSheet, Round } from './types';

export type SheetStatus = AnswerStatus | 'repeated';

export interface CheckedAnswer {
  status: SheetStatus;
  /** For a repeated answer: the index of the category where it already counts. */
  repeatOf?: number;
}

/** One entry per category, in the round's order. */
export function checkSheet(round: Pick<Round, 'letter' | 'categories'>, answers: AnswerSheet): CheckedAnswer[] {
  const firstAt = new Map<string, number>();
  return round.categories.map((category, index): CheckedAnswer => {
    const raw = answers[category.id] ?? '';
    const status = checkAnswer(raw, round.letter, category.id);
    if (status !== 'valid') return { status };
    const key = answerKey(raw);
    const repeatOf = firstAt.get(key);
    if (repeatOf !== undefined) return { status: 'repeated', repeatOf };
    firstAt.set(key, index);
    return { status };
  });
}

/** The status of one category's answer, with the rest of the sheet taken into account. */
export function sheetStatus(round: Pick<Round, 'letter' | 'categories'>, answers: AnswerSheet, categoryId: string): SheetStatus {
  const index = round.categories.findIndex((c) => c.id === categoryId);
  return checkSheet(round, answers)[index]?.status ?? 'empty';
}
