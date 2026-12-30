/**
 * Pass and play: 2 to 4 players share one phone.
 *
 * Everyone plays the same letter and categories, one after another. Between
 * turns the phone is handed over, and nobody's answers are shown until the last
 * player has finished. Then the round is scored like any multiplayer round
 * (multiplayer.ts): answers two players both gave cancel.
 *
 * This file is the whole game as plain data and functions; nothing here is
 * stored on a server or needs an account.
 *
 *   handoff  "Pass the phone to Ann"      -> beginTurn
 *   playing  Ann plays the timed round    -> finishTurn
 *   ...the same for each player...
 *   done     results (passAndPlayResults)
 */
import { cleanAnswer, normalizeAnswer } from './answers';
import { MATCH_MAX_PLAYERS, MATCH_MIN_PLAYERS, matchAnswersFromSheet, rankMatch, scoreMatch, type MatchPlayerResult, type MatchRank } from './multiplayer';
import type { AnswerSheet, Round } from './types';

export const MAX_PLAYER_NAME_LENGTH = 16;

export interface PassPlayer {
  id: string;
  name: string;
}

export type PassAndPlayPhase = 'handoff' | 'playing' | 'done';

export interface PassAndPlayState {
  round: Round;
  players: PassPlayer[];
  /** Index of the player whose turn it is. Equal to players.length when everyone has played. */
  turn: number;
  phase: PassAndPlayPhase;
  /** Player id -> their answers. Only players who have finished their turn. */
  sheets: Record<string, AnswerSheet>;
}

/**
 * The names as the game uses them: trimmed, cut to length, "Player 2" where
 * one is blank, and a number added where two are the same, so every player can
 * be told apart on the results screen.
 */
export function playerNames(raw: readonly string[]): string[] {
  const taken = new Set<string>();
  return raw.map((entry, i) => {
    const base = Array.from(cleanAnswer(entry)).slice(0, MAX_PLAYER_NAME_LENGTH).join('').trim() || `Player ${i + 1}`;
    let name = base;
    for (let n = 2; taken.has(normalizeAnswer(name)); n++) name = `${base} ${n}`;
    taken.add(normalizeAnswer(name));
    return name;
  });
}

/** Starts a game. Throws when the number of players is not 2 to 4. */
export function createPassAndPlay(round: Round, names: readonly string[]): PassAndPlayState {
  if (names.length < MATCH_MIN_PLAYERS || names.length > MATCH_MAX_PLAYERS) {
    throw new Error(`Pass and play needs ${MATCH_MIN_PLAYERS} to ${MATCH_MAX_PLAYERS} players.`);
  }
  const players = playerNames(names).map((name, i) => ({ id: `p${i + 1}`, name }));
  return { round, players, turn: 0, phase: 'handoff', sheets: {} };
}

/** The player holding the phone, or the one it is being passed to. Null when the game is over. */
export function currentPlayer(state: PassAndPlayState): PassPlayer | null {
  return state.phase === 'done' ? null : (state.players[state.turn] ?? null);
}

/** The player has the phone and starts their round. Does nothing outside a handoff. */
export function beginTurn(state: PassAndPlayState): PassAndPlayState {
  return state.phase === 'handoff' ? { ...state, phase: 'playing' } : state;
}

/** Stores the current player's answers and moves to the next handoff, or to the results. Does nothing unless a turn is being played. */
export function finishTurn(state: PassAndPlayState, answers: AnswerSheet): PassAndPlayState {
  const player = state.players[state.turn];
  if (state.phase !== 'playing' || !player) return state;
  const known = new Set(state.round.categories.map((c) => c.id));
  const sheet: AnswerSheet = {};
  for (const [categoryId, text] of Object.entries(answers)) if (known.has(categoryId) && typeof text === 'string') sheet[categoryId] = text;
  const turn = state.turn + 1;
  return { ...state, turn, phase: turn >= state.players.length ? 'done' : 'handoff', sheets: { ...state.sheets, [player.id]: sheet } };
}

export interface PassAndPlayResults {
  /** One per player, in turn order. */
  players: (MatchPlayerResult & { name: string })[];
  /** Best score first. */
  ranks: MatchRank[];
}

/** The scores, once everyone has played. Null before that. */
export function passAndPlayResults(state: PassAndPlayState): PassAndPlayResults | null {
  if (state.phase !== 'done') return null;
  const scored = scoreMatch(
    state.round,
    state.players.map((p) => ({ playerId: p.id, answers: matchAnswersFromSheet(state.round, state.sheets[p.id] ?? {}) })),
  );
  return {
    players: scored.map((result, i) => ({ ...result, name: state.players[i].name })),
    ranks: rankMatch(scored),
  };
}
