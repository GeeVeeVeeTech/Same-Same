/**
 * POST /api/purchases/webhook
 *
 * Called by RevenueCat when a hint pack is bought or refunded. Runs on the
 * server only. The rules are in src/server/purchases.ts.
 */
import { purchaseWebhook } from '@/server/purchaseRoutes';

export function POST(request: Request): Promise<Response> {
  return purchaseWebhook(request);
}
