/** The signed-in player's row in public.profiles (supabase/migrations). */
export interface Profile {
  id: string;
  displayName: string;
  createdAt: string;
  /** Null until the player finishes or skips Learn mode. */
  onboardingCompletedAt: string | null;
  /** Read-only in the app: only the server changes it. */
  hintBalance: number;
}

export interface ProfileRow {
  id: string;
  display_name: string;
  created_at: string;
  onboarding_completed_at: string | null;
  hint_balance: number;
}

export const PROFILE_COLUMNS = 'id, display_name, created_at, onboarding_completed_at, hint_balance';

export const DISPLAY_NAME_MAX = 40;

export function toProfile(row: ProfileRow): Profile {
  return {
    id: row.id,
    displayName: row.display_name,
    createdAt: row.created_at,
    onboardingCompletedAt: row.onboarding_completed_at,
    hintBalance: Number.isFinite(row.hint_balance) ? Math.max(0, Math.trunc(row.hint_balance)) : 0,
  };
}

/**
 * A display name the database will accept (1 to 40 characters after trimming),
 * or null when there is nothing usable. Runs of whitespace become one space.
 */
export function cleanDisplayName(raw: string): string | null {
  const name = Array.from(raw.replace(/\s+/g, ' ').trim()).slice(0, DISPLAY_NAME_MAX).join('').trim();
  return name.length > 0 ? name : null;
}

/** "Ada Lovelace" from the name parts Apple gives on first sign-in, or null. */
export function nameFromApple(fullName: { givenName?: string | null; familyName?: string | null } | null | undefined): string | null {
  return cleanDisplayName([fullName?.givenName, fullName?.familyName].filter(Boolean).join(' '));
}
