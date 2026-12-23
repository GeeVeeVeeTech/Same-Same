/**
 * POST /api/signspeak/realtime/client_secrets
 *
 * Returns a short-lived Sign-Speak client secret for one realtime recognition
 * session. Runs on the server only: SIGN_SPEAK_API_KEY has no EXPO_PUBLIC_
 * prefix, so it is never bundled into the app and never returned.
 * The rules are in src/server/signSpeakRealtimeMint.ts.
 */
import { parseAllowedOrigins, withCors } from '@/server/signSpeakProxy';
import { createRealtimeMintHandler } from '@/server/signSpeakRealtimeMint';

const mint = createRealtimeMintHandler({
  apiKey: process.env.SIGN_SPEAK_API_KEY?.trim() || undefined,
  appToken: process.env.SIGN_SPEAK_APP_TOKEN?.trim() || undefined,
  // Optional overrides. Defaults: iris.5.glance, with iris.5.glimpse for interim text.
  model: process.env.SIGN_SPEAK_REALTIME_MODEL?.trim() || undefined,
  interimModel: process.env.SIGN_SPEAK_REALTIME_INTERIM_MODEL?.trim() || undefined,
});
// Web pages on other origins that may call this (localhost is always allowed).
const handle = withCors(mint, parseAllowedOrigins(process.env.SIGN_SPEAK_ALLOWED_ORIGINS));

export function POST(request: Request): Promise<Response> {
  return handle(request);
}

export function OPTIONS(request: Request): Promise<Response> {
  return handle(request);
}
