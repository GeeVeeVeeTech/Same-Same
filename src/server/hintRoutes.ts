/** The hint handler, wired to this server's environment. */
import { CATEGORY_BANK } from '@/data/categoryBank';
// Server only: this file is imported from an API route and nowhere else, so the answers are not in the app.
import hintAnswers from '@/data/hintAnswers.json';

import { createSupabaseHintStore } from './hintStore';
import { createHintHandlers } from './hints';
import { parseAllowedOrigins, withCors } from './signSpeakProxy';
import { bearerToken, createSupabaseServer } from './supabaseServer';

const db = createSupabaseServer({
  supabaseUrl: process.env.SUPABASE_URL?.trim() || process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() || undefined,
  serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || undefined,
});

const handlers = createHintHandlers({
  store: db ? createSupabaseHintStore(db) : null,
  authenticate: async (request) => {
    const token = bearerToken(request);
    return token && db ? db.userIdFor(token) : null;
  },
  bank: CATEGORY_BANK,
  answers: hintAnswers.answers,
});

// Web pages on other origins that may call this (see SIGN_SPEAK_ALLOWED_ORIGINS in the README).
export const hintSpend = withCors(handlers.spend, parseAllowedOrigins(process.env.SIGN_SPEAK_ALLOWED_ORIGINS));
