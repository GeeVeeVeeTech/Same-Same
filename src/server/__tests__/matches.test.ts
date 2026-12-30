/** @jest-environment node */
import { CATEGORY_BANK } from '@/data/categoryBank';
import { seededRng } from '@/game';

import {
  FILL_WINDOW_MS,
  MAX_ACTIVE_MATCHES,
  PLAY_WINDOW_MS,
  ROUND_WINDOW_MS,
  createMatchHandlers,
  dueAction,
  seatState,
  type MatchRow,
  type MatchStore,
  type MatchSummary,
} from '../matches';

// These tests are about other rules, and their answers are made-up words. The word check has its own tests (words.test.ts).
jest.mock('@/game/words', () => ({ ...jest.requireActual('@/game/words'), isMadeOfKnownWords: () => true }));

const T0 = Date.parse('2026-12-30T12:00:00Z');
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** An in-memory MatchStore that follows the rules of join_match and close_match. */
function memoryStore(clock: { now: number }) {
  const matches: MatchRow[] = [];
  const copy = (m: MatchRow): MatchRow => ({ ...m, players: m.players.map((p) => ({ ...p, answers: p.answers ? [...p.answers] : null })) });
  const iso = () => new Date(clock.now).toISOString();
  const store: MatchStore & { matches: MatchRow[]; closes: number } = {
    matches,
    closes: 0,
    listForUser: async (userId, limit) =>
      matches
        .filter((m) => m.players.some((p) => p.userId === userId))
        .sort((a, b) => {
          const at = (m: MatchRow) => m.players.find((p) => p.userId === userId)!.joinedAt;
          return at(a) < at(b) ? 1 : at(a) > at(b) ? -1 : 0;
        })
        .slice(0, limit)
        .map(copy),
    get: async (id) => {
      const found = matches.find((m) => m.id === id);
      return found ? copy(found) : null;
    },
    joinOrCreate: async (userId, size, fresh, fillAfter) => {
      const waiting = (m: MatchRow) => m.status === 'open' && m.size === size && m.createdAt > fillAfter;
      const byAge = [...matches].sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
      const mine = byAge.find((m) => waiting(m) && m.players.some((p) => p.userId === userId && !p.submittedAt));
      if (mine) return mine.id;
      const player = (seat: number) => ({ userId, seat, joinedAt: iso(), startedAt: null, submittedAt: null, answers: null, score: null, rank: null });
      const open = byAge.find((m) => waiting(m) && !m.players.some((p) => p.userId === userId));
      if (!open) {
        const id = `00000000-0000-4000-8000-${String(matches.length + 1).padStart(12, '0')}`;
        matches.push({ id, size, letter: fresh.letter, categoryIds: fresh.categoryIds, status: 'open', createdAt: iso(), finishedAt: null, begunNoticeAt: null, finishedNoticeAt: null, players: [player(1)] });
        return id;
      }
      const seat = [1, 2, 3, 4].find((s) => !open.players.some((p) => p.seat === s))!;
      open.players.push(player(seat));
      if (open.players.length >= open.size) open.status = 'full';
      return open.id;
    },
    markStarted: async (matchId, userId, at) => {
      const p = matches.find((m) => m.id === matchId)?.players.find((x) => x.userId === userId);
      if (p && !p.startedAt) p.startedAt = at;
    },
    saveAnswers: async (matchId, userId, answers, at) => {
      const p = matches.find((m) => m.id === matchId)?.players.find((x) => x.userId === userId);
      if (!p || p.submittedAt) return 'exists';
      p.answers = answers;
      p.submittedAt = at;
      return 'ok';
    },
    close: async (matchId, status, rows) => {
      const m = matches.find((x) => x.id === matchId);
      if (!m || (m.status !== 'open' && m.status !== 'full')) return;
      store.closes += 1;
      m.status = status;
      m.finishedAt = iso();
      for (const row of rows) Object.assign(m.players.find((p) => p.userId === row.userId) ?? {}, { score: row.score, rank: row.rank });
    },
    claimNotice: async (matchId, notice) => {
      const m = matches.find((x) => x.id === matchId);
      const key = notice === 'begun' ? 'begunNoticeAt' : 'finishedNoticeAt';
      if (!m || m[key]) return false;
      m[key] = iso();
      return true;
    },
    displayNames: async (ids) => Object.fromEntries(ids.filter((id) => id !== 'nameless').map((id) => [id, `Name of ${id}`])),
  };
  return store;
}

function setup(mode: '1v1' | 'group' = '1v1') {
  const clock = { now: T0 };
  const store = memoryStore(clock);
  const pushes: { to: string[]; title: string; url: string }[] = [];
  const handlers = createMatchHandlers({
    store,
    // In these tests the bearer token is the user id.
    authenticate: async (request) => request.headers.get('authorization')?.replace('Bearer ', '') || null,
    bank: CATEGORY_BANK,
    now: () => clock.now,
    rng: seededRng(7),
    notify: async (userIds, message) => {
      pushes.push({ to: [...userIds].sort(), title: message.title, url: message.data.url });
    },
  });

  const call = async (handler: (r: Request) => Promise<Response>, user: string | null, path: string, body?: unknown) => {
    const response = await handler(
      new Request(`https://app.example/api/matches/${path}`, {
        method: body === undefined ? 'GET' : 'POST',
        headers: { ...(user ? { Authorization: `Bearer ${user}` } : {}), ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
        body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
      }),
    );
    return { status: response.status, body: (await response.json()) as any };
  };

  const api = {
    find: (user: string | null, as: unknown = mode) => call(handlers.find, user, 'find', { mode: as }),
    list: (user: string | null) => call(handlers.list, user, 'list'),
    detail: (user: string | null, id: string) => call(handlers.detail, user, `detail?id=${id}`),
    start: (user: string | null, matchId: unknown) => call(handlers.start, user, 'start', { matchId }),
    submit: (user: string | null, matchId: unknown, answers: unknown) => call(handlers.submit, user, 'submit', { matchId, answers }),
  };

  /** Starts the round and submits one answer per category: `word(category index)`. */
  const play = async (user: string, matchId: string, word: (i: number, letter: string) => string) => {
    const started = await api.start(user, matchId);
    const { letter, categories } = started.body.round as { letter: string; categories: { id: string }[] };
    return api.submit(user, matchId, categories.map((c, i) => ({ categoryId: c.id, text: word(i, letter) })));
  };

  return { clock, store, handlers, call, api, play, pushes };
}

const unique = (tag: string) => (i: number, letter: string) => `${letter}${tag}${i}`;

describe('seatState and dueAction', () => {
  const joinedAt = new Date(T0).toISOString();
  it('follows a player from waiting to done, and to forfeit when a deadline passes', () => {
    expect(seatState({ joinedAt, startedAt: null, submittedAt: null }, T0 + PLAY_WINDOW_MS)).toBe('waiting');
    expect(seatState({ joinedAt, startedAt: null, submittedAt: null }, T0 + PLAY_WINDOW_MS + 1)).toBe('forfeit');
    const startedAt = new Date(T0 + HOUR).toISOString();
    expect(seatState({ joinedAt, startedAt, submittedAt: null }, T0 + HOUR + ROUND_WINDOW_MS)).toBe('playing');
    expect(seatState({ joinedAt, startedAt, submittedAt: null }, T0 + HOUR + ROUND_WINDOW_MS + 1)).toBe('forfeit');
    expect(seatState({ joinedAt, startedAt, submittedAt: startedAt }, T0 + 99 * HOUR)).toBe('done');
  });

  it('leaves an open match alone until its time to fill has run out', () => {
    const player = (userId: string, submittedAt: string | null) => ({ userId, seat: 1, joinedAt, startedAt: submittedAt, submittedAt, answers: null, score: null, rank: null });
    const match: MatchRow = { id: 'm', size: 3, letter: 'B', categoryIds: [], status: 'open', createdAt: joinedAt, finishedAt: null, begunNoticeAt: null, finishedNoticeAt: null, players: [player('a', joinedAt), player('b', joinedAt)] };
    expect(dueAction(match, T0 + FILL_WINDOW_MS - 1)).toBe('none');
    expect(dueAction(match, T0 + FILL_WINDOW_MS)).toBe('finish');
    expect(dueAction({ ...match, players: [player('a', joinedAt)] }, T0 + FILL_WINDOW_MS)).toBe('cancel');
    expect(dueAction({ ...match, status: 'full' }, T0)).toBe('finish');
    expect(dueAction({ ...match, status: 'full', players: [player('a', joinedAt), player('b', null)] }, T0)).toBe('none');
    expect(dueAction({ ...match, status: 'finished' }, T0 + 99 * HOUR)).toBe('none');
  });
});

describe('finding a match', () => {
  it('opens a match, and the next player joins it', async () => {
    const { api, store } = setup();
    const first = await api.find('ann');
    expect(first.status).toBe(200);
    expect(first.body.match).toMatchObject({ mode: '1v1', size: 2, status: 'open', openSeats: 1, letter: null, me: { seat: 1, state: 'waiting' } });
    expect(first.body.match.players).toEqual([{ seat: 1, name: 'Name of ann', me: true, state: 'waiting', score: null, rank: null }]);

    const second = await api.find('bob');
    expect(second.body.match.id).toBe(first.body.match.id);
    expect(second.body.match).toMatchObject({ status: 'full', openSeats: 0, joinsCloseAt: null, me: { seat: 2 } });
    expect(second.body.match.players.map((p: { name: string; me: boolean }) => [p.name, p.me])).toEqual([
      ['Name of ann', false],
      ['Name of bob', true],
    ]);
    expect(store.matches).toHaveLength(1);
  });

  it('a group has four seats: players fill a match, then the next one opens', async () => {
    const { api, store } = setup('group');
    const first = (await api.find('ann')).body.match;
    expect(first).toMatchObject({ mode: 'group', size: 4, status: 'open', openSeats: 3 });
    expect((await api.find('bob')).body.match).toMatchObject({ id: first.id, status: 'open', openSeats: 2 });
    expect((await api.find('cat')).body.match).toMatchObject({ id: first.id, status: 'open', openSeats: 1 });
    expect((await api.find('dan')).body.match).toMatchObject({ id: first.id, status: 'full', openSeats: 0, me: { seat: 4 } });
    expect((await api.find('eve')).body.match.id).not.toBe(first.id);
    expect(store.matches.map((m) => m.players.length)).toEqual([4, 1]);
  });

  it('keeps the 1v1 and group queues apart', async () => {
    const { api, store } = setup();
    const duel = (await api.find('ann', '1v1')).body.match.id;
    const group = (await api.find('bob', 'group')).body.match.id;
    expect(group).not.toBe(duel);
    // A player can wait in both at once, and is seated in the right one each time.
    expect((await api.find('ann', 'group')).body.match).toMatchObject({ id: group, mode: 'group', openSeats: 2 });
    expect((await api.find('cat', '1v1')).body.match).toMatchObject({ id: duel, mode: '1v1', status: 'full' });
    expect((await api.find('ann', 'group')).body.match.id).toBe(group);
    expect(store.matches.map((m) => [m.size, m.players.length])).toEqual([
      [2, 2],
      [4, 2],
    ]);
  });

  it('returns the match the player is already waiting in, and a new one once they have played it', async () => {
    const { api, play } = setup();
    const id = (await api.find('ann')).body.match.id;
    expect((await api.find('ann')).body.match.id).toBe(id);
    await api.find('bob');
    await play('ann', id, unique('a'));
    expect((await api.find('ann')).body.match.id).not.toBe(id);
  });

  it('never seats a player against themselves', async () => {
    const { api, clock, store } = setup();
    await api.find('ann');
    await api.find('ann');
    clock.now += FILL_WINDOW_MS;
    await api.find('ann');
    expect(store.matches).toHaveLength(2);
    expect(store.matches.every((m) => m.players.length === 1)).toBe(true);
  });

  it('does not put a player in a match whose time to fill has run out', async () => {
    const { api, clock } = setup();
    const old = (await api.find('ann')).body.match.id;
    clock.now += FILL_WINDOW_MS;
    expect((await api.find('bob')).body.match.id).not.toBe(old);
  });

  it('limits how many matches a player has going', async () => {
    const { api } = setup();
    for (let i = 0; i < MAX_ACTIVE_MATCHES; i++) {
      await api.find('ann');
      await api.find(`opponent${i}`);
    }
    const refused = await api.find('ann');
    expect(refused.status).toBe(409);
    expect(refused.body.error.code).toBe('too_many_matches');
  });

  it('refuses an unknown mode, a signed-out caller and the wrong method', async () => {
    const { api, call, handlers, store } = setup();
    for (const mode of ['2v2', 3, null, '']) expect((await api.find('ann', mode)).status).toBe(400);
    expect((await call(handlers.find, 'ann', 'find', { size: 3 })).status).toBe(400);
    expect((await call(handlers.find, 'ann', 'find', 'not json')).status).toBe(400);
    expect(store.matches).toHaveLength(0);
    expect((await api.find(null)).status).toBe(401);
    expect((await call(handlers.find, 'ann', 'find')).status).toBe(405);
  });

  it('answers 500 with no database and 502 when the session cannot be checked', async () => {
    const request = () => new Request('https://app.example/api/matches/list', { headers: { Authorization: 'Bearer ann' } });
    const none = createMatchHandlers({ store: null, authenticate: async () => 'ann', bank: CATEGORY_BANK });
    expect((await none.list(request())).status).toBe(500);
    const broken = createMatchHandlers({ store: memoryStore({ now: T0 }), authenticate: async () => Promise.reject(new Error('down')), bank: CATEGORY_BANK });
    expect((await broken.list(request())).status).toBe(502);
  });
});

describe('playing a round', () => {
  it('reveals the round on start and keeps the same clock when started again', async () => {
    const { api, clock } = setup();
    const id = (await api.find('ann')).body.match.id;
    await api.find('bob');
    const started = await api.start('ann', id);
    expect(started.status).toBe(200);
    expect(started.body.round.letter).toMatch(/^[A-Z]$/);
    expect(started.body.round.categories).toHaveLength(12);
    expect(started.body.round.timerSeconds).toBe(180);
    expect(started.body.match).toMatchObject({ letter: started.body.round.letter, me: { state: 'playing', startBy: null } });
    expect(started.body.answersDueAt).toBe(new Date(T0 + ROUND_WINDOW_MS).toISOString());
    expect(started.body.secondsLeft).toBe(180);

    clock.now += MINUTE;
    const again = await api.start('ann', id);
    expect(again.body.secondsLeft).toBe(120);
    clock.now += 5 * MINUTE;
    expect((await api.start('ann', id)).body.secondsLeft).toBe(0);
    expect(again.body.startedAt).toBe(started.body.startedAt);
    expect(again.body.answersDueAt).toBe(started.body.answersDueAt);
    expect(again.body.round).toEqual(started.body.round);
  });

  it('gives every player of a match the same round', async () => {
    const { api } = setup();
    const id = (await api.find('ann')).body.match.id;
    await api.find('bob');
    expect((await api.start('bob', id)).body.round).toEqual((await api.start('ann', id)).body.round);
  });

  it('hides the letter until the player starts, and other answers until the match is finished', async () => {
    const { api, play } = setup();
    const id = (await api.find('ann')).body.match.id;
    await api.find('bob');
    const submitted = await play('ann', id, unique('a'));
    expect(submitted.status).toBe(200);
    expect(submitted.body.match).toMatchObject({ status: 'full', me: { state: 'done', score: null } });
    expect(submitted.body.match.results).toBeUndefined();

    const bobsView = (await api.detail('bob', id)).body.match;
    expect(bobsView.letter).toBeNull();
    expect(bobsView.results).toBeUndefined();
    expect(JSON.stringify(bobsView)).not.toContain('a0');
    expect(bobsView.players.map((p: { state: string }) => p.state)).toEqual(['done', 'waiting']);
  });

  it('takes one submission per player', async () => {
    const { api, play } = setup();
    const id = (await api.find('ann')).body.match.id;
    await api.find('bob');
    await play('ann', id, unique('a'));
    const again = await api.submit('ann', id, []);
    expect([again.status, again.body.error.code]).toEqual([409, 'already_played']);
    expect((await api.start('ann', id)).body.error.code).toBe('already_played');
  });

  it('refuses answers before the round is started, and after its time is up', async () => {
    const { api, clock } = setup();
    const id = (await api.find('ann')).body.match.id;
    await api.find('bob');
    expect((await api.submit('ann', id, [])).body.error.code).toBe('not_started');
    await api.start('ann', id);
    clock.now += ROUND_WINDOW_MS + 1;
    expect((await api.submit('ann', id, [])).body.error.code).toBe('too_late');
    expect((await api.start('ann', id)).body.error.code).toBe('too_late');
  });

  it('refuses a start after the time to play has run out', async () => {
    const { api, clock } = setup();
    const id = (await api.find('ann')).body.match.id;
    await api.find('bob');
    clock.now += PLAY_WINDOW_MS + 1;
    const late = await api.start('ann', id);
    expect(late.status).toBe(409);
    expect(['too_late', 'match_over']).toContain(late.body.error.code);
  });

  it('refuses answers that cannot be read, and matches the caller is not in', async () => {
    const { api } = setup();
    const id = (await api.find('ann')).body.match.id;
    await api.find('bob');
    await api.start('ann', id);
    expect((await api.submit('ann', id, { nope: true })).status).toBe(400);
    for (const result of [await api.start('zed', id), await api.submit('zed', id, []), await api.detail('zed', id)]) {
      expect([result.status, result.body.error.code]).toEqual([404, 'not_found']);
    }
    expect((await api.detail('ann', '00000000-0000-4000-8000-999999999999')).status).toBe(404);
    expect((await api.detail('ann', 'not-an-id')).status).toBe(400);
    expect((await api.start('ann', 12)).status).toBe(400);
  });
});

describe('finishing a match', () => {
  it('scores the match when the last player submits: shared answers cancel', async () => {
    const { api, play, store } = setup();
    const id = (await api.find('ann')).body.match.id;
    await api.find('bob');
    // Both give the same answer for the first three categories; ann leaves the last one blank.
    await play('ann', id, (i, letter) => (i < 3 ? `${letter}same${i}` : i === 11 ? '' : `${letter}ann${i}`));
    const last = await play('bob', id, (i, letter) => (i < 3 ? `${letter}SAME${i}` : `${letter}bob${i}`));

    const match = last.body.match as MatchSummary;
    expect(match.status).toBe('finished');
    expect(match.players.map((p) => [p.name, p.score, p.rank])).toEqual([
      ['Name of ann', 8, 2],
      ['Name of bob', 9, 1],
    ]);
    expect(match.me).toMatchObject({ state: 'done', score: 9, rank: 1 });
    expect(match.results?.winners).toEqual([2]);
    expect(match.results?.categories).toHaveLength(12);
    const [ann, bob] = match.results!.players;
    expect(ann.answers[0]).toMatchObject({ status: 'duplicate', points: 0, sharedWith: [2] });
    expect(bob.answers[0]).toMatchObject({ status: 'duplicate', points: 0, sharedWith: [1] });
    expect(ann.answers[5]).toMatchObject({ status: 'unique', points: 1, sharedWith: [] });
    expect(ann.answers[11]).toMatchObject({ status: 'blank', points: 0 });
    expect([ann.forfeit, bob.forfeit, ann.me, bob.me]).toEqual([false, false, false, true]);
    expect(store.closes).toBe(1);

    // The other player sees the same result, from their side.
    const annsView = (await api.detail('ann', id)).body.match as MatchSummary;
    expect(annsView.me).toMatchObject({ score: 8, rank: 2 });
    expect(annsView.letter).toMatch(/^[A-Z]$/);
    expect(annsView.results?.players.map((p) => p.me)).toEqual([true, false]);
    expect(store.closes).toBe(1);
  });

  it('never sends account ids to the app', async () => {
    const { api, play } = setup();
    const ann = '11111111-1111-4111-8111-111111111111';
    const bob = '22222222-2222-4222-8222-222222222222';
    const id = (await api.find(ann)).body.match.id;
    await api.find(bob);
    await play(ann, id, unique('a'));
    const done = await play(bob, id, unique('a'));
    const sent = JSON.stringify([done.body, (await api.list(ann)).body, (await api.detail(ann, id)).body]).replace(/Name of [0-9a-f-]+/g, '');
    expect(sent).not.toContain(ann);
    expect(sent).not.toContain(bob);
  });

  it('wrong-letter answers score nothing, whatever the app says', async () => {
    const { api, play } = setup();
    const id = (await api.find('ann')).body.match.id;
    await api.find('bob');
    await play('ann', id, () => '1 not the letter');
    const done = await play('bob', id, unique('b'));
    expect(done.body.match.players.map((p: { score: number }) => p.score)).toEqual([0, 12]);
    expect(done.body.match.results.players[0].answers[0].status).toBe('rejected');
  });

  it('waits for players, then begins with the ones it has when the time to fill runs out', async () => {
    const { api, play, clock } = setup('group');
    const id = (await api.find('ann')).body.match.id;
    const joined = await api.find('bob');
    expect(joined.body.match).toMatchObject({ status: 'open', openSeats: 2, joinsCloseAt: new Date(T0 + FILL_WINDOW_MS).toISOString() });
    const early = await api.start('ann', id);
    expect([early.status, early.body.error.code]).toEqual([409, 'still_filling']);

    clock.now += FILL_WINDOW_MS;
    expect((await api.detail('ann', id)).body.match).toMatchObject({ status: 'open', openSeats: 0, joinsCloseAt: null, me: { state: 'waiting' } });
    // Too late to join this one: a new player gets a match of their own.
    expect((await api.find('cat')).body.match.id).not.toBe(id);
    await play('ann', id, unique('a'));
    const bobDone = await play('bob', id, unique('b'));
    expect(bobDone.body.match).toMatchObject({ status: 'finished', mode: 'group', size: 4 });

    const later = (await api.list('ann')).body.matches[0] as MatchSummary;
    expect(later).toMatchObject({ id, status: 'finished', openSeats: 0 });
    expect(later.players.map((p) => p.score)).toEqual([12, 12]);
    expect(later.players.map((p) => p.rank)).toEqual([1, 1]);
    expect(later.results).toBeUndefined();
    expect((await api.detail('bob', id)).body.match.results.winners).toEqual([1, 2]);
  });

  it('cancels a match nobody else joined in time', async () => {
    const { api, clock, store } = setup();
    const id = (await api.find('ann')).body.match.id;
    expect((await api.start('ann', id)).body.error.code).toBe('still_filling');
    clock.now += FILL_WINDOW_MS - 1;
    expect((await api.detail('ann', id)).body.match.status).toBe('open');
    clock.now += 1;
    const match = (await api.detail('ann', id)).body.match as MatchSummary;
    expect(match).toMatchObject({ status: 'cancelled', openSeats: 0, letter: expect.any(String) });
    expect(store.matches[0].players[0].startedAt).toBeNull();
    expect(match.results).toBeUndefined();
    expect((await api.start('ann', id)).body.error.code).toBe('match_over');
  });

  it('a player who never plays forfeits: they score 0 and the match finishes without them', async () => {
    const { api, play, clock } = setup();
    const id = (await api.find('ann')).body.match.id;
    await api.find('bob');
    await play('ann', id, unique('a'));
    clock.now += PLAY_WINDOW_MS + 1;
    const match = (await api.detail('ann', id)).body.match as MatchSummary;
    expect(match.status).toBe('finished');
    expect(match.players.map((p) => [p.state, p.score, p.rank])).toEqual([
      ['done', 12, 1],
      ['forfeit', 0, 2],
    ]);
    expect(match.results?.players[1]).toMatchObject({ forfeit: true, score: 0 });
    expect(match.results?.players[1].answers.every((a) => a.status === 'blank')).toBe(true);
  });

  it('a player who starts and never submits forfeits when their round time is up', async () => {
    const { api, play, clock } = setup();
    const id = (await api.find('ann')).body.match.id;
    await api.find('bob');
    await api.start('bob', id);
    clock.now += ROUND_WINDOW_MS + 1;
    const done = await play('ann', id, unique('a'));
    expect(done.body.match.status).toBe('finished');
    expect(done.body.match.players.map((p: { state: string; score: number }) => [p.state, p.score])).toEqual([
      ['done', 12],
      ['forfeit', 0],
    ]);
  });

  it('lists a player\'s matches newest first, with a fallback name', async () => {
    const { api, clock } = setup();
    const first = (await api.find('ann')).body.match.id;
    await api.find('nameless');
    clock.now += MINUTE;
    const second = (await api.find('ann')).body.match.id;
    const list = (await api.list('ann')).body.matches as MatchSummary[];
    expect(list.map((m) => m.id)).toEqual([second, first]);
    expect(list[1].players.map((p) => p.name)).toEqual(['Name of ann', 'Player']);
    expect((await api.list('zed')).body.matches).toEqual([]);
    expect((await api.list(null)).status).toBe(401);
  });

  it('still returns the saved answers when scoring the match fails, and scores it on the next read', async () => {
    const { api, play, store } = setup();
    const id = (await api.find('ann')).body.match.id;
    await api.find('bob');
    await play('ann', id, unique('a'));
    const close = store.close;
    store.close = async () => Promise.reject(new Error('database down'));
    const done = await play('bob', id, unique('b'));
    expect(done.status).toBe(200);
    expect(done.body.match).toMatchObject({ status: 'full', me: { state: 'done' } });
    store.close = close;
    expect((await api.detail('bob', id)).body.match.status).toBe('finished');
  });
});

describe('notifications', () => {
  it('tells the waiting player a 1v1 has begun when the second player joins, once', async () => {
    const { api, pushes } = setup();
    const id = (await api.find('ann')).body.match.id as string;
    expect(pushes).toEqual([]);
    await api.find('bob');
    expect(pushes).toEqual([{ to: ['ann'], title: 'Your match has begun', url: `/match?id=${id}` }]);
    await api.detail('ann', id);
    await api.list('bob');
    expect(pushes).toHaveLength(1);
  });

  it('tells a group it has begun when the time to fill runs out, the next time anyone asks', async () => {
    const { api, clock, pushes } = setup('group');
    const id = (await api.find('ann')).body.match.id as string;
    await api.find('bob');
    await api.find('cat');
    expect(pushes).toEqual([]);
    clock.now += FILL_WINDOW_MS;
    await api.detail('cat', id);
    expect(pushes).toEqual([{ to: ['ann', 'bob'], title: 'Your match has begun', url: `/match?id=${id}` }]);
  });

  it('leaves out the player whose own request noticed the match had begun', async () => {
    const { api, clock, pushes } = setup('group');
    const id = (await api.find('ann')).body.match.id as string;
    await api.find('bob');
    clock.now += FILL_WINDOW_MS;
    await api.start('bob', id);
    expect(pushes).toEqual([{ to: ['ann'], title: 'Your match has begun', url: `/match?id=${id}` }]);
  });

  it('tells the others the results are in when the last player submits, once', async () => {
    const { api, play, pushes } = setup();
    const id = (await api.find('ann')).body.match.id as string;
    await api.find('bob');
    await play('ann', id, unique('a'));
    expect(pushes.filter((p) => p.title === 'Results are in')).toEqual([]);
    await play('bob', id, unique('b'));
    expect(pushes.filter((p) => p.title === 'Results are in')).toEqual([{ to: ['ann'], title: 'Results are in', url: `/match?id=${id}` }]);
    await api.detail('ann', id);
    await api.detail('bob', id);
    expect(pushes.filter((p) => p.title === 'Results are in')).toHaveLength(1);
  });

  it('says nothing about a match that is cancelled', async () => {
    const { api, clock, pushes } = setup();
    const id = (await api.find('ann')).body.match.id as string;
    clock.now += FILL_WINDOW_MS;
    expect((await api.detail('ann', id)).body.match.status).toBe('cancelled');
    expect(pushes).toEqual([]);
  });

  it('still answers when sending fails', async () => {
    const clock = { now: T0 };
    const store = memoryStore(clock);
    const handlers = createMatchHandlers({
      store,
      authenticate: async (request) => request.headers.get('authorization')?.replace('Bearer ', '') || null,
      bank: CATEGORY_BANK,
      now: () => clock.now,
      notify: async () => {
        throw new Error('push service down');
      },
    });
    const find = (user: string) =>
      handlers.find(new Request('https://app.example/api/matches/find', { method: 'POST', headers: { Authorization: `Bearer ${user}` }, body: JSON.stringify({ mode: '1v1' }) }));
    await find('ann');
    expect((await find('bob')).status).toBe(200);
  });
});
