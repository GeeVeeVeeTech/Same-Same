/**
 * POST /api/push/unregister
 *
 * Runs on the server only. The rules are in src/server/push.ts.
 */
import { pushUnregister } from '@/server/pushRoutes';

export function POST(request: Request): Promise<Response> {
  return pushUnregister(request);
}

export function OPTIONS(request: Request): Promise<Response> {
  return pushUnregister(request);
}
