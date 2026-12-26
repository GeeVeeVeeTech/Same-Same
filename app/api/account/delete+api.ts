/**
 * POST /api/account/delete
 *
 * Deletes the signed-in caller's account. Runs on the server only:
 * SUPABASE_SERVICE_ROLE_KEY has no EXPO_PUBLIC_ prefix, so it is never bundled
 * into the app. The rules are in src/server/accountDelete.ts.
 */
import { createAccountDeleteHandler } from '@/server/accountDelete';
import { parseAllowedOrigins, withCors } from '@/server/signSpeakProxy';

const remove = createAccountDeleteHandler({
  supabaseUrl: process.env.SUPABASE_URL?.trim() || process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() || undefined,
  serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || undefined,
});
// Web pages on other origins that may call this (see SIGN_SPEAK_ALLOWED_ORIGINS in the README).
const handle = withCors(remove, parseAllowedOrigins(process.env.SIGN_SPEAK_ALLOWED_ORIGINS));

export function POST(request: Request): Promise<Response> {
  return handle(request);
}

export function OPTIONS(request: Request): Promise<Response> {
  return handle(request);
}
