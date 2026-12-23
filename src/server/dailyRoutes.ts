/** The Daily Letter handlers, wired to this server's environment. Shared by the three route files. */
import { CATEGORY_BANK } from '@/data/categoryBank';

import { createDailyHandlers } from './daily';
import { createSupabaseDailyStore } from './dailyStore';
import { parseAllowedOrigins, withCors } from './signSpeakProxy';
import { bearerToken, createSupabaseServer } from './supabaseServer';

const db = createSupabaseServer({
  supabaseUrl: process.env.SUPABASE_URL?.trim() || process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() || undefined,
  serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || undefined,
});

const handlers = createDailyHandlers({
  store: db ? createSupabaseDailyStore(db) : null,
  authenticate: async (request) => {
    const token = bearerToken(request);
    return token && db ? db.userIdFor(token) : null;
  },
  bank: CATEGORY_BANK,
  cronSecret: process.env.DAILY_CRON_SECRET?.trim() || undefined,
});

// Web pages on other origins that may call these (see SIGN_SPEAK_ALLOWED_ORIGINS in the README).
const origins = parseAllowedOrigins(process.env.SIGN_SPEAK_ALLOWED_ORIGINS);

export const dailySubmit = withCors(handlers.submit, origins);
export const dailyLeaderboard = withCors(handlers.leaderboard, origins);
/** Called by the scheduled job, never by a browser: no CORS. */
export const dailyFinalize = handlers.finalize;
