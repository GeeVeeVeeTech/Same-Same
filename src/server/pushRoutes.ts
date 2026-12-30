/** The push handlers and the sender, wired to this server's environment. */
import { createPushHandlers, createPushSender } from './push';
import { createSupabasePushStore } from './pushStore';
import { parseAllowedOrigins, withCors } from './signSpeakProxy';
import { bearerToken, createSupabaseServer } from './supabaseServer';

const db = createSupabaseServer({
  supabaseUrl: process.env.SUPABASE_URL?.trim() || process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() || undefined,
  serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || undefined,
});
const store = db ? createSupabasePushStore(db) : null;

const handlers = createPushHandlers({
  store,
  authenticate: async (request) => {
    const token = bearerToken(request);
    return token && db ? db.userIdFor(token) : null;
  },
});

const origins = parseAllowedOrigins(process.env.SIGN_SPEAK_ALLOWED_ORIGINS);

export const pushRegister = withCors(handlers.register, origins);
export const pushUnregister = withCors(handlers.unregister, origins);

/** Sends a notification to players' phones. Undefined when the server has no database access. */
export const sendPush = store ? createPushSender({ store, accessToken: process.env.EXPO_PUSH_ACCESS_TOKEN?.trim() || undefined }) : undefined;
