/**
 * Demo account support.
 *
 * The public demo is a normal Supabase user whose app_metadata carries
 * `role: "demo"` (set by an admin / seed script via the service role —
 * app_metadata cannot be changed by the user themselves). Demo users can
 * read their seeded meetings, search, and use recall within daily caps,
 * but every mutation is refused: in server actions here, and again in
 * Postgres via the restrictive RLS policies and triggers in migration
 * 0013 (which also cover direct API calls and security-definer RPCs).
 */

export const DEMO_READ_ONLY_MESSAGE =
  "This is a read-only demo account, so meetings cannot be created, edited, or deleted here.";

interface MaybeUser {
  app_metadata?: Record<string, unknown> | null;
}

export function isDemoUser(user: MaybeUser | null | undefined): boolean {
  return user?.app_metadata?.role === "demo";
}

/** Throw the standard read-only error when the user is the demo account. */
export function assertNotDemo(user: MaybeUser | null | undefined): void {
  if (isDemoUser(user)) {
    throw new Error(DEMO_READ_ONLY_MESSAGE);
  }
}
