/**
 * POST /api/hints/spend
 *
 * Runs on the server only. The rules are in src/server/hints.ts.
 */
import { hintSpend } from '@/server/hintRoutes';

export function POST(request: Request): Promise<Response> {
  return hintSpend(request);
}

export function OPTIONS(request: Request): Promise<Response> {
  return hintSpend(request);
}
