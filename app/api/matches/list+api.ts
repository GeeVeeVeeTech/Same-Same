/**
 * GET /api/matches/list
 *
 * Runs on the server only. The rules are in src/server/matches.ts.
 */
import { matchList } from '@/server/matchRoutes';

export function GET(request: Request): Promise<Response> {
  return matchList(request);
}

export function OPTIONS(request: Request): Promise<Response> {
  return matchList(request);
}
