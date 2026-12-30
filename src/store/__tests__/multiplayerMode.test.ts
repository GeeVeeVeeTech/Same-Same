import { CATEGORY_BANK } from '@/data/categoryBank';
import { createRound, passAndPlayResults, DEFAULT_ROUND_CONFIG } from '@/game';

import { useGameStore } from '../gameStore';

// These tests are about other rules, and their answers are made-up words. The word check has its own tests (words.test.ts).
jest.mock('@/game/words', () => ({ ...jest.requireActual('@/game/words'), isMadeOfKnownWords: () => true }));

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.mock factories cannot use import
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const store = () => useGameStore.getState();

describe('pass and play in the game store', () => {
  beforeEach(() => store().abandonRound());

  it('deals one round for the game and waits at the first handoff', () => {
    store().startPassGame(['Ann', '', 'Cat']);
    const s = store();
    expect(s.status).toBe('idle');
    expect(s.round).toBeNull();
    expect(s.passGame?.phase).toBe('handoff');
    expect(s.passGame?.players.map((p) => p.name)).toEqual(['Ann', 'Player 2', 'Cat']);
    expect(s.passGame?.round.categories).toHaveLength(DEFAULT_ROUND_CONFIG.categoryCount);
    expect(s.passGame?.round.timerSeconds).toBe(s.settings.timerSeconds);
  });

  it('plays each turn on the same round and keeps answers apart', () => {
    store().startPassGame(['Ann', 'Bob']);
    const round = store().passGame!.round;
    const [first, second] = round.categories;

    store().startPassTurn(1_000);
    expect(store()).toMatchObject({ mode: 'pass', status: 'playing', answers: {}, endsAt: 1_000 + round.timerSeconds * 1000 });
    expect(store().round).toBe(round);
    expect(store().passGame?.phase).toBe('playing');
    store().setAnswer(first.id, `${round.letter}ear`);
    store().setAnswer(second.id, `${round.letter}read`);
    store().finishRound('player');
    expect(store().status).toBe('finished');
    expect(store().passGame).toMatchObject({ phase: 'handoff', turn: 1 });

    // The second player starts with an empty sheet.
    store().startPassTurn(5_000);
    expect(store()).toMatchObject({ mode: 'pass', status: 'playing', answers: {} });
    expect(store().round).toBe(round);
    store().setAnswer(first.id, `${round.letter}at`);
    store().setAnswer(second.id, `${round.letter}READ`);
    store().finishRound('time-up');

    const results = passAndPlayResults(store().passGame!);
    expect(store().passGame?.phase).toBe('done');
    expect(results?.players.map((p) => [p.name, p.score])).toEqual([
      ['Ann', 1],
      ['Bob', 1],
    ]);
    expect(results?.players[0].answers[1].status).toBe('duplicate');
  });

  it('does not start a turn outside a handoff', () => {
    store().startPassTurn();
    expect(store().status).toBe('idle');
    store().startPassGame(['Ann', 'Bob']);
    store().startPassTurn(1_000);
    store().setAnswer(store().round!.categories[0].id, 'kept');
    store().startPassTurn(9_000);
    expect(store().answers).not.toEqual({});
    expect(store().endsAt).toBe(1_000 + store().round!.timerSeconds * 1000);
  });

  it('reports a game that cannot be started, and quitting clears the game', () => {
    store().startPassGame(['Ann']);
    expect(store().passGame).toBeNull();
    expect(store().roundError).toMatch(/2 to 4 players/);
    store().startPassGame(['Ann', 'Bob']);
    store().startPassTurn();
    store().abandonRound();
    expect(store()).toMatchObject({ passGame: null, mode: 'classic', status: 'idle', roundError: null });
  });

  it('a solo round after a game is a normal round again', () => {
    store().startPassGame(['Ann', 'Bob']);
    store().prepareRound();
    expect(store()).toMatchObject({ passGame: null, mode: 'classic', status: 'setup' });
  });
});

describe('a turn-based match round in the game store', () => {
  beforeEach(() => store().abandonRound());
  const round = { ...createRound(DEFAULT_ROUND_CONFIG, CATEGORY_BANK), id: 'match-m1' };

  it('starts with the time the server says is left', () => {
    store().startMatchRound(round, 'm1', 95, 2_000);
    expect(store()).toMatchObject({ mode: 'match', matchId: 'm1', status: 'playing', endsAt: 2_000 + 95_000, passGame: null });
    expect(store().round).toBe(round);
    store().startMatchRound(round, 'm1', -4, 2_000);
    expect(store().endsAt).toBe(2_000);
  });

  it('keeps the answers after the round ends, until they are sent', () => {
    store().startMatchRound(round, 'm1', 180);
    store().setAnswer(round.categories[0].id, 'Something');
    store().finishRound('player');
    expect(store()).toMatchObject({ mode: 'match', matchId: 'm1', status: 'finished', answers: { [round.categories[0].id]: 'Something' } });
    store().abandonRound();
    expect(store()).toMatchObject({ mode: 'classic', matchId: null, answers: {} });
  });
});
