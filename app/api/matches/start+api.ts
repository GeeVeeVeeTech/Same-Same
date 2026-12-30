/**
 * POST /api/matches/start
 *
 * Runs on the server only. The rules are in src/server/matches.ts.
 */
import { matchStart } from '@/server/matchRoutes';

export function POST(request: Request): Promise<Response> {
  return matchStart(request);
}

export function OPTIONS(request: Request): Promise<Response> {
  return matchStart(request);
}
