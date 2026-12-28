/** @jest-environment node */
import { HINT_PACKS } from '@/game';

import { accountIdFrom, createPurchaseHandlers, type HintPurchase, type PurchaseStore } from '../purchases';

const AUTH = 'Bearer webhook-secret-for-tests';
const ANN = '11111111-2222-4333-8444-555555555555';
const PACK = HINT_PACKS[1];

function setup(options: { allowTestStore?: boolean; players?: string[] } = {}) {
  const players = new Set(options.players ?? [ANN]);
  const store: PurchaseStore & { balances: Record<string, number>; rows: Map<string, HintPurchase & { refunded: boolean }> } = {
    balances: {},
    rows: new Map(),
    credit: async (purchase) => {
      if (!players.has(purchase.userId)) return 'no_user';
      const key = `${purchase.store}:${purchase.transactionId}`;
      if (store.rows.has(key)) return 'duplicate';
      store.rows.set(key, { ...purchase, refunded: false });
      store.balances[purchase.userId] = (store.balances[purchase.userId] ?? 0) + purchase.hints;
      return 'credited';
    },
    refund: async (storeName, transactionId) => {
      const row = store.rows.get(`${storeName}:${transactionId}`);
      if (!row || row.refunded) return 'unknown';
      row.refunded = true;
      store.balances[row.userId] = Math.max(0, (store.balances[row.userId] ?? 0) - row.hints);
      return 'refunded';
    },
  };
  const handlers = createPurchaseHandlers({ store, webhookAuth: AUTH, allowTestStore: options.allowTestStore });
  return { store, handlers };
}

const event = (overrides: Record<string, unknown> = {}) => ({
  type: 'NON_RENEWING_PURCHASE',
  id: 'event-1',
  product_id: PACK.productId,
  transaction_id: 'tx-1',
  original_transaction_id: 'tx-1',
  store: 'APP_STORE',
  environment: 'PRODUCTION',
  app_user_id: ANN,
  original_app_user_id: ANN,
  aliases: [ANN],
  price: 1.99,
  ...overrides,
});

const post = (body: unknown, auth: string | null = AUTH) =>
  new Request('https://app.example/api/purchases/webhook', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: auth } : {}) },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

const send = async (handlers: ReturnType<typeof setup>['handlers'], overrides: Record<string, unknown> = {}) => {
  const response = await handlers.webhook(post({ api_version: '1.0', event: event(overrides) }));
  return { status: response.status, body: await response.json() };
};

describe('purchase webhook', () => {
  it('credits the hints the product is worth, not anything the event says', async () => {
    const { handlers, store } = setup();
    const sent = await send(handlers, { hints: 9999, quantity: 50 });
    expect(sent).toEqual({ status: 200, body: { received: true, result: 'credited' } });
    expect(store.balances[ANN]).toBe(PACK.hints);
    expect(store.rows.get('APP_STORE:tx-1')).toMatchObject({ userId: ANN, productId: PACK.productId, hints: PACK.hints, environment: 'PRODUCTION', eventId: 'event-1' });
  });

  it('credits a transaction once, however often the event arrives', async () => {
    const { handlers, store } = setup();
    await send(handlers);
    expect((await send(handlers)).body.result).toBe('duplicate');
    expect((await send(handlers, { id: 'event-2' })).body.result).toBe('duplicate');
    expect(store.balances[ANN]).toBe(PACK.hints);
  });

  it('credits separate transactions separately', async () => {
    const { handlers, store } = setup();
    await send(handlers);
    await send(handlers, { transaction_id: 'tx-2', product_id: HINT_PACKS[0].productId });
    expect(store.balances[ANN]).toBe(PACK.hints + HINT_PACKS[0].hints);
  });

  it('credits sandbox purchases (TestFlight)', async () => {
    const { handlers, store } = setup();
    expect((await send(handlers, { environment: 'SANDBOX' })).body.result).toBe('credited');
    expect(store.rows.get('APP_STORE:tx-1')?.environment).toBe('SANDBOX');
  });

  it('finds the account among the customer\'s other ids', async () => {
    const { handlers, store } = setup();
    const sent = await send(handlers, { app_user_id: '$RCAnonymousID:abc', original_app_user_id: '$RCAnonymousID:abc', aliases: ['$RCAnonymousID:abc', ANN.toUpperCase()] });
    expect(sent.body.result).toBe('credited');
    expect(store.balances[ANN]).toBe(PACK.hints);
  });

  it('answers 200 and credits nobody when the customer is not an account', async () => {
    const { handlers, store } = setup();
    const anonymous = await send(handlers, { app_user_id: '$RCAnonymousID:abc', original_app_user_id: '$RCAnonymousID:abc', aliases: [] });
    expect(anonymous).toEqual({ status: 200, body: { received: true, result: 'no_user' } });
    const deleted = await send(handlers, { app_user_id: '99999999-2222-4333-8444-555555555555', original_app_user_id: null, aliases: null });
    expect(deleted.body.result).toBe('no_user');
    expect(store.rows.size).toBe(0);
  });

  it('ignores other products, other stores and other events', async () => {
    const { handlers, store } = setup();
    expect((await send(handlers, { product_id: 'something_else' })).body.result).toBe('ignored_product');
    expect((await send(handlers, { store: 'AMAZON' })).body.result).toBe('ignored_store');
    expect((await send(handlers, { store: 'TEST_STORE' })).body.result).toBe('ignored_store');
    for (const type of ['TEST', 'INITIAL_PURCHASE', 'RENEWAL', 'TRANSFER', '']) {
      expect(await send(handlers, { type })).toEqual({ status: 200, body: { received: true, result: 'ignored_event_type' } });
    }
    expect(store.rows.size).toBe(0);
  });

  it('credits Google Play purchases, apart from App Store ones with the same transaction id', async () => {
    const { handlers, store } = setup();
    expect((await send(handlers, { store: 'PLAY_STORE' })).body.result).toBe('credited');
    expect((await send(handlers, { store: 'PLAY_STORE' })).body.result).toBe('duplicate');
    expect((await send(handlers, { store: 'APP_STORE' })).body.result).toBe('credited');
    expect(store.balances[ANN]).toBe(PACK.hints * 2);
  });

  it('credits Test Store purchases only when the server allows them', async () => {
    const { handlers, store } = setup({ allowTestStore: true });
    expect((await send(handlers, { store: 'TEST_STORE' })).body.result).toBe('credited');
    expect(store.balances[ANN]).toBe(PACK.hints);
  });

  it('takes the hints back on a refund, once, and not below zero', async () => {
    const { handlers, store } = setup();
    await send(handlers);
    store.balances[ANN] = 4; // most were spent
    expect((await send(handlers, { type: 'CANCELLATION', id: 'event-9', price: -1.99 })).body.result).toBe('refunded');
    expect(store.balances[ANN]).toBe(0);
    store.balances[ANN] = 20;
    expect((await send(handlers, { type: 'CANCELLATION', id: 'event-10' })).body.result).toBe('unknown');
    expect(store.balances[ANN]).toBe(20);
    expect((await send(handlers, { type: 'CANCELLATION', transaction_id: 'never-seen' })).body.result).toBe('unknown');
  });

  it('requires the shared secret, exactly', async () => {
    const { handlers, store } = setup();
    for (const auth of [null, 'Bearer wrong', 'webhook-secret-for-tests', `${AUTH}x`, AUTH.slice(0, -1)]) {
      const response = await handlers.webhook(post({ event: event() }, auth));
      expect(response.status).toBe(401);
    }
    expect(store.rows.size).toBe(0);
  });

  it('never runs without a secret or a database', async () => {
    const { store } = setup();
    for (const options of [{ store, webhookAuth: undefined }, { store, webhookAuth: '  ' }, { store: null, webhookAuth: AUTH }]) {
      const response = await createPurchaseHandlers(options).webhook(post({ event: event() }, options.webhookAuth ?? ''));
      expect(response.status).toBe(500);
    }
    expect(store.rows.size).toBe(0);
  });

  it('answers 500 when the database fails, so the event is sent again', async () => {
    const { handlers, store } = setup();
    store.credit = async () => {
      throw new Error('down');
    };
    expect((await send(handlers)).status).toBe(500);
  });

  it('rejects bad bodies and other methods', async () => {
    const { handlers } = setup();
    for (const body of ['not json', 'null', '{}', '{"event":"x"}']) expect((await handlers.webhook(post(body))).status).toBe(400);
    expect((await send(handlers, { transaction_id: '' })).status).toBe(400);
    expect((await handlers.webhook(new Request('https://app.example/api/purchases/webhook', { headers: { Authorization: AUTH } }))).status).toBe(405);
  });
});

describe('accountIdFrom', () => {
  it('prefers the current id and skips anonymous ones', () => {
    expect(accountIdFrom({ app_user_id: ANN, aliases: ['$RCAnonymousID:x'] })).toBe(ANN);
    expect(accountIdFrom({ app_user_id: '$RCAnonymousID:x', aliases: 'nope' })).toBeNull();
    expect(accountIdFrom({})).toBeNull();
  });
});
