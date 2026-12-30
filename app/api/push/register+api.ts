/**
 * POST /api/push/register
 *
 * Runs on the server only. The rules are in src/server/push.ts.
 */
import { pushRegister } from '@/server/pushRoutes';

export function POST(request: Request): Promise<Response> {
  return pushRegister(request);
}

export function OPTIONS(request: Request): Promise<Response> {
  return pushRegister(request);
}
