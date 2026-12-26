/**
 * POST /api/daily/finalize
 *
 * Runs on the server only. The rules are in src/server/daily.ts.
 */
import { dailyFinalize } from '@/server/dailyRoutes';

export function POST(request: Request): Promise<Response> {
  return dailyFinalize(request);
}
