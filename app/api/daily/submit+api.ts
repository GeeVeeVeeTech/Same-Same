/**
 * POST /api/daily/submit
 *
 * Runs on the server only. The rules are in src/server/daily.ts.
 */
import { dailySubmit } from '@/server/dailyRoutes';

export function POST(request: Request): Promise<Response> {
  return dailySubmit(request);
}

export function OPTIONS(request: Request): Promise<Response> {
  return dailySubmit(request);
}
