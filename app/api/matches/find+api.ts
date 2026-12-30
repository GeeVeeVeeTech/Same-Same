/**
 * POST /api/matches/find
 *
 * Runs on the server only. The rules are in src/server/matches.ts.
 */
import { matchFind } from '@/server/matchRoutes';

export function POST(request: Request): Promise<Response> {
  return matchFind(request);
}

export function OPTIONS(request: Request): Promise<Response> {
  return matchFind(request);
}
