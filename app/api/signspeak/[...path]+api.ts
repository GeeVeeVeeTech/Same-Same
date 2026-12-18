/**
 * Sign-Speak proxy (Expo Router API route; deploy with EAS Hosting).
 *
 * Runs on the server only. SIGN_SPEAK_API_KEY is a server environment variable
 * (no EXPO_PUBLIC_ prefix), so it is never bundled into the app and never returned.
 * The forwarding rules, allowlist and limits are in src/server/signSpeakProxy.ts.
 */
import { createSignSpeakProxy, parseAllowedOrigins, withCors } from '@/server/signSpeakProxy';

const proxy = createSignSpeakProxy({
  apiKey: process.env.SIGN_SPEAK_API_KEY?.trim() || undefined,
  // Callers must send this in X-App-Token (the app sends EXPO_PUBLIC_SIGN_SPEAK_APP_TOKEN).
  appToken: process.env.SIGN_SPEAK_APP_TOKEN?.trim() || undefined,
});
// Web pages on other origins that may call this (localhost is always allowed).
const handle = withCors(proxy, parseAllowedOrigins(process.env.SIGN_SPEAK_ALLOWED_ORIGINS));

export function GET(request: Request): Promise<Response> {
  return handle(request);
}

export function POST(request: Request): Promise<Response> {
  return handle(request);
}

export function OPTIONS(request: Request): Promise<Response> {
  return handle(request);
}
