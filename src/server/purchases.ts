/**
 * Bought hints on the server: the RevenueCat webhook.
 *
 *   POST /api/purchases/webhook      called by RevenueCat, never by the app
 *
 * How a purchase becomes hints:
 *   1. The app buys a hint pack through the App Store or Google Play, as the RevenueCat
 *      customer whose id is the player's account id.
 *   2. RevenueCat checks the purchase with the store and posts an event here.
 *   3. This route credits the hints, once per store transaction.
 *
 * Rules:
 *   - The request must carry the shared secret in the Authorization header,
 *     exactly as it is set in the RevenueCat dashboard. Without a secret on the
 *     server the route answers 500: it never runs open.
 *   - The app is never trusted to say that it bought something. Only this
 *     route adds bought hints.
 *   - How many hints a product is worth comes from HINT_PACKS, not the event.
 *   - RevenueCat sends an event again when it does not get a 200, and may send
 *     one twice. Crediting is keyed on the store transaction, so repeats add
 *     nothing. Events that can never be credited (another product, no player)
 *     are answered 200 so they are not sent again; a database failure is
 *     answered 500 so they are.
 *   - A refund (CANCELLATION) takes the hints back, down to zero.
 *
 * Storage is behind PurchaseStore, so the rules are tested without a database.
 */
import { hintsForProduct } from '@/game';

import { sameToken } from './signSpeakProxy';
import { UUID } from './supabaseServer';

export type CreditResult = 'credited' | 'duplicate' | 'no_user';
export type RefundResult = 'refunded' | 'unknown';

export interface HintPurchase {
  userId: string;
  store: string;
  transactionId: string;
  productId: string;
  hints: number;
  environment: string;
  eventId: string | null;
}

export interface PurchaseStore {
  credit(purchase: HintPurchase): Promise<CreditResult>;
  refund(store: string, transactionId: string): Promise<RefundResult>;
}

export interface PurchaseOptions {
  /** Null when the server has no database access configured. */
  store: PurchaseStore | null;
  /** The Authorization header value RevenueCat is set to send. With none, the route answers 500. */
  webhookAuth?: string;
  /**
   * Also credit purchases from RevenueCat's Test Store, which are simulated and cost nothing.
   * Off unless set: with it on, anyone holding the Test Store key can mint hints.
   */
  allowTestStore?: boolean;
}

export const MAX_WEBHOOK_BYTES = 100_000;

function reply(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
}
function fail(status: number, code: string, message: string): Response {
  return reply(status, { error: { type: 'purchase_error', code, message } });
}
/** 200: RevenueCat must not send this event again. */
const done = (result: string) => reply(200, { received: true, result });

const text = (value: unknown): string => (typeof value === 'string' ? value : '');

/** The player an event is about: the first account id among the customer's ids. Anonymous ids are not accounts. */
export function accountIdFrom(event: Record<string, unknown>): string | null {
  const ids = [event.app_user_id, event.original_app_user_id, ...(Array.isArray(event.aliases) ? event.aliases : [])];
  for (const id of ids) if (typeof id === 'string' && UUID.test(id)) return id.toLowerCase();
  return null;
}

/** The stores whose purchases are credited. */
const STORES = ['APP_STORE', 'PLAY_STORE'];

export function createPurchaseHandlers(options: PurchaseOptions) {
  const { store } = options;
  const stores = new Set(options.allowTestStore ? [...STORES, 'TEST_STORE'] : STORES);

  return {
    async webhook(request: Request): Promise<Response> {
      if (request.method !== 'POST') return fail(405, 'method_not_allowed', 'Use POST.');
      const secret = options.webhookAuth?.trim();
      if (!store || !secret) return fail(500, 'not_configured', 'Purchases are not set up on this server.');
      if (!sameToken((request.headers.get('authorization') ?? '').trim(), secret)) return fail(401, 'unauthorized', 'Wrong or missing authorization.');

      let event: Record<string, unknown>;
      try {
        const raw = await request.text();
        if (raw.length > MAX_WEBHOOK_BYTES) return fail(413, 'payload_too_large', 'That is too much to send.');
        const body = JSON.parse(raw) as { event?: unknown } | null;
        if (typeof body?.event !== 'object' || body.event === null) return fail(400, 'bad_request', 'There is no event in the body.');
        event = body.event as Record<string, unknown>;
      } catch {
        return fail(400, 'bad_request', 'Send JSON.');
      }

      const type = text(event.type);
      if (type !== 'NON_RENEWING_PURCHASE' && type !== 'CANCELLATION') return done('ignored_event_type');

      const productId = text(event.product_id);
      const hints = hintsForProduct(productId);
      if (hints === null) return done('ignored_product');
      const storeName = text(event.store);
      if (!stores.has(storeName)) return done('ignored_store');
      const transactionId = text(event.transaction_id);
      if (!transactionId || transactionId.length > 200) return fail(400, 'bad_request', 'The event has no transaction id.');

      try {
        if (type === 'CANCELLATION') return done(await store.refund(storeName, transactionId));

        const userId = accountIdFrom(event);
        // Bought by a customer that is not an account. The app signs the player in to RevenueCat
        // before every purchase, so this should not happen; there is nobody to credit.
        if (!userId) return done('no_user');
        return done(
          await store.credit({
            userId,
            store: storeName,
            transactionId,
            productId,
            hints,
            environment: text(event.environment) || 'UNKNOWN',
            eventId: text(event.id) || null,
          }),
        );
      } catch {
        // Not a 200: RevenueCat sends the event again.
        return fail(500, 'upstream_error', 'The purchase could not be saved.');
      }
    },
  };
}
