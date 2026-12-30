/** @jest-environment node */
import { EXPO_PUSH_URL, PUSH_BATCH, createPushHandlers, createPushSender, isExpoPushToken, type PushStore } from '../push';

const TOKEN = 'ExponentPushToken[abc-DEF_123]';

function memoryStore() {
  const owners = new Map<string, { userId: string; platform: string }>();
  const store: PushStore & { owners: typeof owners } = {
    owners,
    saveToken: async (userId, token, platform) => void owners.set(token, { userId, platform }),
    removeToken: async (userId, token) => {
      if (owners.get(token)?.userId === userId) owners.delete(token);
    },
    tokensFor: async (userIds) => [...owners].filter(([, o]) => userIds.includes(o.userId)).map(([token]) => token),
    dropTokens: async (tokens) => tokens.forEach((t) => owners.delete(t)),
  };
  return store;
}

function setup() {
  const store = memoryStore();
  const handlers = createPushHandlers({ store, authenticate: async (request) => request.headers.get('authorization')?.replace('Bearer ', '') || null });
  const post = (handler: (r: Request) => Promise<Response>, user: string | null, body: unknown) =>
    handler(new Request('https://app.example/api/push', { method: 'POST', headers: user ? { Authorization: `Bearer ${user}` } : {}, body: typeof body === 'string' ? body : JSON.stringify(body) }));
  return { store, handlers, post };
}

describe('isExpoPushToken', () => {
  it('takes Expo push tokens only', () => {
    expect(isExpoPushToken(TOKEN)).toBe(true);
    expect(isExpoPushToken('ExpoPushToken[abc]')).toBe(true);
    expect(['', 'abc', 'ExponentPushToken[]', 'ExponentPushToken[a b]', `${TOKEN}&user_id=eq.x`, 5, null].some(isExpoPushToken)).toBe(false);
  });
});

describe('registering a phone', () => {
  it('needs a signed-in caller, a token and a platform', async () => {
    const { handlers, post, store } = setup();
    expect((await post(handlers.register, null, { token: TOKEN, platform: 'ios' })).status).toBe(401);
    expect((await post(handlers.register, 'ann', { token: 'nope', platform: 'ios' })).status).toBe(400);
    expect((await post(handlers.register, 'ann', { token: TOKEN, platform: 'web' })).status).toBe(400);
    expect((await post(handlers.register, 'ann', 'not json')).status).toBe(400);
    expect(store.owners.size).toBe(0);
  });

  it('gives the token to the caller, and moves it when another player signs in on the phone', async () => {
    const { handlers, post, store } = setup();
    expect((await post(handlers.register, 'ann', { token: TOKEN, platform: 'ios' })).status).toBe(200);
    expect(store.owners.get(TOKEN)).toEqual({ userId: 'ann', platform: 'ios' });
    await post(handlers.register, 'bob', { token: TOKEN, platform: 'ios' });
    expect(store.owners.get(TOKEN)?.userId).toBe('bob');
  });

  it('forgets a token only for the player who has it', async () => {
    const { handlers, post, store } = setup();
    await post(handlers.register, 'ann', { token: TOKEN, platform: 'android' });
    expect((await post(handlers.unregister, 'bob', { token: TOKEN })).status).toBe(200);
    expect(store.owners.has(TOKEN)).toBe(true);
    await post(handlers.unregister, 'ann', { token: TOKEN });
    expect(store.owners.has(TOKEN)).toBe(false);
  });

  it('answers 500 when the server has no database', async () => {
    const handlers = createPushHandlers({ store: null, authenticate: async () => 'ann' });
    expect((await handlers.register(new Request('https://app.example', { method: 'POST', body: '{}' }))).status).toBe(500);
  });
});

describe('sending', () => {
  const message = { title: 'Results are in', body: 'See who won.', data: { url: '/match?id=1' } };

  it('sends one message per phone of the players named, and to nobody else', async () => {
    const store = memoryStore();
    await store.saveToken('ann', 'ExponentPushToken[a1]', 'ios');
    await store.saveToken('ann', 'ExponentPushToken[a2]', 'android');
    await store.saveToken('bob', 'ExponentPushToken[b1]', 'ios');
    const calls: { url: string; body: any[]; headers: Record<string, string> }[] = [];
    const fetchImpl = (async (url: string, init: RequestInit) => {
      const body = JSON.parse(init.body as string);
      calls.push({ url, body, headers: init.headers as Record<string, string> });
      return new Response(JSON.stringify({ data: body.map(() => ({ status: 'ok', id: 'x' })) }));
    }) as unknown as typeof fetch;
    await createPushSender({ store, fetchImpl })(['ann'], message);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(EXPO_PUSH_URL);
    expect(calls[0].headers.Authorization).toBeUndefined();
    expect(calls[0].body.map((m) => m.to).sort()).toEqual(['ExponentPushToken[a1]', 'ExponentPushToken[a2]']);
    expect(calls[0].body[0]).toMatchObject({ title: 'Results are in', body: 'See who won.', data: { url: '/match?id=1' }, channelId: 'matches' });
  });

  it('sends in batches and adds the access token when there is one', async () => {
    const store = memoryStore();
    for (let i = 0; i < PUSH_BATCH + 5; i++) await store.saveToken('ann', `ExponentPushToken[t${i}]`, 'ios');
    const sizes: number[] = [];
    let auth = '';
    const fetchImpl = (async (_url: string, init: RequestInit) => {
      sizes.push(JSON.parse(init.body as string).length);
      auth = (init.headers as Record<string, string>).Authorization;
      return new Response(JSON.stringify({ data: [] }));
    }) as unknown as typeof fetch;
    await createPushSender({ store, fetchImpl, accessToken: 'secret' })(['ann'], message);
    expect(sizes).toEqual([PUSH_BATCH, 5]);
    expect(auth).toBe('Bearer secret');
  });

  it('forgets a phone the push service says no longer has the app', async () => {
    const store = memoryStore();
    await store.saveToken('ann', 'ExponentPushToken[gone]', 'ios');
    await store.saveToken('ann', 'ExponentPushToken[here]', 'ios');
    const fetchImpl = (async (_url: string, init: RequestInit) => {
      const body = JSON.parse(init.body as string) as { to: string }[];
      return new Response(
        JSON.stringify({ data: body.map((m) => (m.to.includes('gone') ? { status: 'error', message: 'x', details: { error: 'DeviceNotRegistered' } } : { status: 'ok', id: 'x' })) }),
      );
    }) as unknown as typeof fetch;
    await createPushSender({ store, fetchImpl })(['ann'], message);
    expect([...store.owners.keys()]).toEqual(['ExponentPushToken[here]']);
  });

  it('never throws: not when the service is down, nor when the store is', async () => {
    const store = memoryStore();
    await store.saveToken('ann', TOKEN, 'ios');
    const down = (async () => {
      throw new Error('network');
    }) as unknown as typeof fetch;
    await expect(createPushSender({ store, fetchImpl: down })(['ann'], message)).resolves.toBeUndefined();
    const broken = { ...store, tokensFor: async () => Promise.reject(new Error('db')) };
    await expect(createPushSender({ store: broken, fetchImpl: down })(['ann'], message)).resolves.toBeUndefined();
  });

  it('asks nobody when no players are named', async () => {
    let called = false;
    const fetchImpl = (async () => {
      called = true;
      return new Response('{}');
    }) as unknown as typeof fetch;
    await createPushSender({ store: memoryStore(), fetchImpl })([], message);
    expect(called).toBe(false);
  });
});
