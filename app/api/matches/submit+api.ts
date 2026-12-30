/**
 * POST /api/matches/submit
 *
 * Runs on the server only. The rules are in src/server/matches.ts.
 */
import { matchSubmit } from '@/server/matchRoutes';

export function POST(request: Request): Promise<Response> {
  return matchSubmit(request);
}

export function OPTIONS(request: Request): Promise<Response> {
  return matchSubmit(request);
}
