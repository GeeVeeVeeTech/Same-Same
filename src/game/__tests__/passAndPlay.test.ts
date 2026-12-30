import { beginTurn, createPassAndPlay, currentPlayer, finishTurn, passAndPlayResults, playerNames, type Round } from '..';

// These tests are about other rules, and their answers are made-up words. The word check has its own tests (words.test.ts).
jest.mock('@/game/words', () => ({ ...jest.requireActual('@/game/words'), isMadeOfKnownWords: () => true }));

const round: Round = {
  id: 'r',
  letter: 'B',
  timerSeconds: 180,
  categories: [
    { id: 'animal', text: 'An animal' },
    { id: 'food', text: 'Something you eat' },
  ],
};

describe('playerNames', () => {
  it('trims names and fills in blank ones', () => {
    expect(playerNames(['  Ann ', '', '   '])).toEqual(['Ann', 'Player 2', 'Player 3']);
  });

  it('tells players with the same name apart', () => {
    expect(playerNames(['Sam', 'sam', 'SAM'])).toEqual(['Sam', 'sam 2', 'SAM 3']);
    expect(playerNames(['Player 2', ''])).toEqual(['Player 2', 'Player 2 2']);
  });

  it('cuts long names', () => {
    expect(playerNames(['A'.repeat(40)])[0]).toHaveLength(16);
  });
});

describe('pass and play', () => {
  it('needs 2 to 4 players', () => {
    expect(() => createPassAndPlay(round, ['Ann'])).toThrow();
    expect(() => createPassAndPlay(round, ['a', 'b', 'c', 'd', 'e'])).toThrow();
    expect(createPassAndPlay(round, ['a', 'b', 'c', 'd']).players).toHaveLength(4);
  });

  it('goes handoff, play, handoff, play, results', () => {
    let state = createPassAndPlay(round, ['Ann', 'Bob']);
    expect([state.phase, currentPlayer(state)?.name]).toEqual(['handoff', 'Ann']);
    expect(passAndPlayResults(state)).toBeNull();

    state = beginTurn(state);
    expect(state.phase).toBe('playing');
    state = finishTurn(state, { animal: 'Bear', food: 'Bread' });
    expect([state.phase, currentPlayer(state)?.name]).toEqual(['handoff', 'Bob']);
    expect(passAndPlayResults(state)).toBeNull();

    state = finishTurn(beginTurn(state), { animal: 'Bat', food: 'bread' });
    expect(state.phase).toBe('done');
    expect(currentPlayer(state)).toBeNull();

    const results = passAndPlayResults(state);
    expect(results?.players.map((p) => [p.name, p.score])).toEqual([
      ['Ann', 1],
      ['Bob', 1],
    ]);
    expect(results?.players[0].answers[1]).toMatchObject({ status: 'duplicate', sharedWith: ['p2'] });
    expect(results?.ranks.map((r) => r.rank)).toEqual([1, 1]);
  });

  it('ignores a finish outside a turn and a begin outside a handoff', () => {
    const start = createPassAndPlay(round, ['Ann', 'Bob']);
    expect(finishTurn(start, { animal: 'Bear' })).toBe(start);
    const playing = beginTurn(start);
    expect(beginTurn(playing)).toBe(playing);
    const done = finishTurn(beginTurn(finishTurn(playing, {})), {});
    expect(beginTurn(done)).toBe(done);
    expect(finishTurn(done, { animal: 'Bear' })).toBe(done);
  });

  it('keeps only answers for the round\'s categories, and a player who answered nothing scores 0', () => {
    let state = beginTurn(createPassAndPlay(round, ['Ann', 'Bob', 'Cat']));
    state = finishTurn(state, { animal: 'Bear', other: 'Boat' });
    expect(state.sheets.p1).toEqual({ animal: 'Bear' });
    state = finishTurn(beginTurn(state), {});
    state = finishTurn(beginTurn(state), { animal: 'Bison', food: 'Beans' });
    const results = passAndPlayResults(state);
    expect(results?.players.map((p) => p.score)).toEqual([1, 0, 2]);
    expect(results?.ranks[0]).toEqual({ playerId: 'p3', score: 2, rank: 1 });
  });
});
