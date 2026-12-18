/**
 * Sign-Speak proxy (Expo Router API route; deploy with EAS Hosting).
 *
 * Runs on the server only. SIGN_SPEAK_API_KEY is a server environment variable
 * (no EXPO_PUBLIC_ prefix), so it is never bundled into the app and never returned.
 * The forwarding rules, allowlist and limits are in src/server/signSpeakProxy.ts.
 */
import { createSignSpeakProxy } from '@/server/signSpeakProxy';

const handle = createSignSpeakProxy({ apiKey: process.env.SIGN_SPEAK_API_KEY?.trim() || undefined });

export function GET(request: Request): Promise<Response> {
  return handle(request);
}

export function POST(request: Request): Promise<Response> {
  return handle(request);
}
