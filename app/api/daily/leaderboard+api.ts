/**
 * GET /api/daily/leaderboard
 *
 * Runs on the server only. The rules are in src/server/daily.ts.
 */
import { dailyLeaderboard } from '@/server/dailyRoutes';

export function GET(request: Request): Promise<Response> {
  return dailyLeaderboard(request);
}

export function OPTIONS(request: Request): Promise<Response> {
  return dailyLeaderboard(request);
}
