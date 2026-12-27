/** PurchaseStore over Supabase's REST API (credit_hint_purchase and refund_hint_purchase). */
import type { CreditResult, PurchaseStore, RefundResult } from './purchases';
import type { SupabaseServer } from './supabaseServer';

async function call(db: SupabaseServer, name: string, args: Record<string, unknown>): Promise<unknown> {
  const response = await db.rest(`rpc/${name}`, { method: 'POST', body: JSON.stringify(args) });
  if (!response.ok) throw new Error(`${name} failed with ${response.status}`);
  return response.json();
}

export function createSupabasePurchaseStore(db: SupabaseServer): PurchaseStore {
  return {
    async credit(purchase) {
      const result = await call(db, 'credit_hint_purchase', {
        p_user: purchase.userId,
        p_store: purchase.store,
        p_transaction: purchase.transactionId,
        p_product: purchase.productId,
        p_hints: purchase.hints,
        p_environment: purchase.environment,
        p_event: purchase.eventId,
      });
      if (result !== 'credited' && result !== 'duplicate' && result !== 'no_user') throw new Error('Unexpected answer from credit_hint_purchase');
      return result satisfies CreditResult;
    },

    async refund(store, transactionId) {
      const result = await call(db, 'refund_hint_purchase', { p_store: store, p_transaction: transactionId });
      if (result !== 'refunded' && result !== 'unknown') throw new Error('Unexpected answer from refund_hint_purchase');
      return result satisfies RefundResult;
    },
  };
}
