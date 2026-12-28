/** The purchase webhook, wired to this server's environment. */
import { createSupabasePurchaseStore } from './purchaseStore';
import { createPurchaseHandlers } from './purchases';
import { createSupabaseServer } from './supabaseServer';

const db = createSupabaseServer({
  supabaseUrl: process.env.SUPABASE_URL?.trim() || process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() || undefined,
  serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || undefined,
});

const handlers = createPurchaseHandlers({
  store: db ? createSupabasePurchaseStore(db) : null,
  webhookAuth: process.env.REVENUECAT_WEBHOOK_AUTH?.trim() || undefined,
  allowTestStore: process.env.REVENUECAT_ALLOW_TEST_STORE?.trim() === '1',
});

/** Called by RevenueCat, never by a browser: no CORS. */
export const purchaseWebhook = handlers.webhook;
