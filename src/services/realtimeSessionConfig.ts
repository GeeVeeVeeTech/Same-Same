/**
 * The one realtime session the app uses, as sent to Sign-Speak's
 * POST /v1/realtime/client_secrets (docs read 2026-12-18).
 *
 * Sign-Speak locks this config into the client secret: the session cannot be
 * changed afterwards (`session.update` is rejected). So whoever mints the secret
 * decides what the session may do and what it costs. The server builds this
 * request itself and takes nothing from the caller.
 *
 * Pure data, no imports: used by the server route and by the dev-only direct path.
 */

export const REALTIME_DEFAULT_MODEL = 'iris.5.glance';
export const REALTIME_DEFAULT_INTERIM_MODEL = 'iris.5.glimpse';
/** Interim captions per second. */
export const REALTIME_INTERIM_RATE_HZ = 3;
/** Sign-Speak accepts 15 or 30. */
export const REALTIME_FPS = 30;
/**
 * Seconds the client secret can be used to start a call (Sign-Speak allows
 * 10 to 600, default 60). It is used within a second or two of being minted.
 */
export const REALTIME_SECRET_TTL_SECONDS = 60;

export interface RealtimeModels {
  /** Final recognition model. */
  model?: string;
  /** Faster model for the live interim text. */
  interimModel?: string;
}

export function realtimeClientSecretRequest({ model, interimModel }: RealtimeModels = {}) {
  return {
    expires_after_seconds: REALTIME_SECRET_TTL_SECONDS,
    session: {
      modalities: ['slr'],
      slr: {
        model: model || REALTIME_DEFAULT_MODEL,
        fps: REALTIME_FPS,
        interim: { model: interimModel || REALTIME_DEFAULT_INTERIM_MODEL, rate_hz: REALTIME_INTERIM_RATE_HZ },
      },
    },
  };
}
