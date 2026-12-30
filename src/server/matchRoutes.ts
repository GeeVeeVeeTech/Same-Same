/** The match handlers, wired to this server's environment. Shared by the route files under app/api/matches. */
import { CATEGORY_BANK } from '@/data/categoryBank';

import { createSupabaseMatchStore } from './matchStore';
import { createMatchHandlers } from './matches';
import { sendPush } from './pushRoutes';
import { parseAllowedOrigins, withCors } from './signSpeakProxy';
import { bearerToken, createSupabaseServer } from './supabaseServer';

const db = createSupabaseServer({
  supabaseUrl: process.env.SUPABASE_URL?.trim() || process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() || undefined,
  serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || undefined,
});

const handlers = createMatchHandlers({
  store: db ? createSupabaseMatchStore(db) : null,
  authenticate: async (request) => {
    const token = bearerToken(request);
    return token && db ? db.userIdFor(token) : null;
  },
  bank: CATEGORY_BANK,
  notify: sendPush,
});

// Web pages on other origins that may call these (see SIGN_SPEAK_ALLOWED_ORIGINS in the README).
const origins = parseAllowedOrigins(process.env.SIGN_SPEAK_ALLOWED_ORIGINS);

export const matchFind = withCors(handlers.find, origins);
export const matchList = withCors(handlers.list, origins);
export const matchDetail = withCors(handlers.detail, origins);
export const matchStart = withCors(handlers.start, origins);
export const matchSubmit = withCors(handlers.submit, origins);
