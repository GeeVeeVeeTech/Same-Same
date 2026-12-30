/**
 * GET /api/matches/detail
 *
 * Runs on the server only. The rules are in src/server/matches.ts.
 */
import { matchDetail } from '@/server/matchRoutes';

export function GET(request: Request): Promise<Response> {
  return matchDetail(request);
}

export function OPTIONS(request: Request): Promise<Response> {
  return matchDetail(request);
}
