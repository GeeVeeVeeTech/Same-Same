import { EMPTY_ANSWER_LOG, answerOrder, answerSource, liveStreak, recordAnswer, recordSignMiss, type AnswerLog } from '../answerLog';
import type { AnswerSheet, Round } from '../types';

/** A different word for each category: the same answer twice in a round counts once. */
const WORDS: Record<string, string> = { a: 'Sun', b: 'Sand', c: 'Salt', d: 'Soap', e: 'Sock', f: 'Snow' };

const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
const round: Round = { id: 'r', letter: 'S', timerSeconds: 120, categories: ids.map((id) => ({ id, text: id })) };

function game() {
  let log: AnswerLog = EMPTY_ANSWER_LOG;
  const answers: AnswerSheet = {};
  return {
    sign(id: string, text = WORDS[id]) {
      answers[id] = text;
      log = recordAnswer(log, id, text, 'sign');
    },
    type(id: string, text: string) {
      answers[id] = text;
      log = recordAnswer(log, id, text, 'typed');
    },
    hint(id: string, text = 'Sand') {
      answers[id] = text;
      log = recordAnswer(log, id, text, 'hint');
    },
    miss(id: string) {
      log = recordSignMiss(log, id);
    },
    get log() {
      return log;
    },
    get streak() {
      return liveStreak(log, round, answers);
    },
    get order() {
      return answerOrder(log, round, answers);
    },
  };
}

describe('answer log', () => {
  it('counts signed answers accepted on the first attempt', () => {
    const g = game();
    g.sign('a');
    g.sign('b');
    expect(g.streak).toEqual({ streak: 2, multiplier: 1, max: 2 });
    g.sign('c');
    expect(g.streak).toEqual({ streak: 3, multiplier: 1.5, max: 3 });
    g.sign('d');
    g.sign('e');
    expect(g.streak).toEqual({ streak: 5, multiplier: 2, max: 5 });
  });

  it('resets on a typed answer, and keeps the best streak', () => {
    const g = game();
    g.sign('a');
    g.sign('b');
    g.sign('c');
    g.type('d', 'Sea');
    expect(g.streak).toEqual({ streak: 0, multiplier: 1, max: 3 });
    g.sign('e');
    expect(g.streak.streak).toBe(1);
  });

  it('resets on a hint', () => {
    const g = game();
    g.sign('a');
    g.hint('b');
    expect(g.streak.streak).toBe(0);
    expect(answerSource(g.log, 'b')).toBe('hint');
  });

  it('does not count an answer signed after a rejected read or a redo', () => {
    const g = game();
    g.sign('a');
    g.miss('b');
    g.sign('b');
    expect(g.streak.streak).toBe(0);
    expect(g.log.entries.b).toEqual({ source: 'sign', signAttempts: 2, firstTry: false });
  });

  it('does not count a category signed a second time', () => {
    const g = game();
    g.sign('a');
    g.sign('a', 'Star');
    expect(g.streak.streak).toBe(0);
  });

  it('does not count a signed answer with the wrong letter', () => {
    const g = game();
    g.sign('a', 'Moon');
    expect(g.streak.streak).toBe(0);
  });

  it('does not count a signed answer already given for an earlier category', () => {
    const g = game();
    g.sign('a');
    g.sign('b', 'sun');
    expect(g.streak).toEqual({ streak: 0, multiplier: 1, max: 1 });
  });

  it('keeps a typed answer in place while it is edited', () => {
    const g = game();
    g.type('b', 'S');
    g.sign('a');
    g.type('b', 'Se');
    g.type('b', 'Sea');
    expect(g.order.slice(0, 2)).toEqual(['b', 'a']);
    // The typed answer came first, so the signed one after it starts a streak of 1.
    expect(g.streak.streak).toBe(1);
  });

  it('moves a re-signed or typed-over answer to the end', () => {
    const g = game();
    g.sign('a');
    g.sign('b');
    g.type('a', 'Sea');
    expect(g.order.slice(0, 2)).toEqual(['b', 'a']);
    expect(g.streak.streak).toBe(0);
  });

  it('drops a cleared answer from the order and lists blanks last in round order', () => {
    const g = game();
    g.sign('c');
    g.type('a', 'Sea');
    g.type('a', '');
    expect(g.order).toEqual(['c', 'a', 'b', 'd', 'e', 'f']);
    expect(g.streak.streak).toBe(1);
    // Signing it later is still a first try: clearing a typed answer is not a signing attempt.
    g.sign('a');
    expect(g.streak.streak).toBe(2);
  });
});
