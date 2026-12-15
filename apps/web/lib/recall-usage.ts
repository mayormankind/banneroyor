import type { SupabaseClient } from "@supabase/supabase-js";
import { getRecallCaps } from "@/lib/env";

/**
 * Daily recall caps, claimed atomically in Postgres before any OpenAI
 * call (claim_recall_usage RPC, migration 0013). Counting happens even
 * when a question turns out to have no evidence: the cap exists to bound
 * spend and scripted abuse, and a simple claim-first rule is auditable.
 *
 * Pre-migration behaviour: if the RPC does not exist yet, the demo
 * account fails closed (a public demo must never run uncapped), while a
 * normal owner account fails open so applying code before the migration
 * cannot break the owner's own recall. Once 0013 is applied both are
 * capped.
 */

export type RecallClaim =
  | { allowed: true }
  | { allowed: false; status: number; message: string };

export const RECALL_USER_LIMIT_MESSAGE =
  "Daily recall limit reached for this account. Please try again tomorrow.";
export const RECALL_GLOBAL_LIMIT_MESSAGE =
  "The daily recall limit for this deployment has been reached. Please try again tomorrow.";
export const RECALL_UNAVAILABLE_MESSAGE =
  "Recall is temporarily unavailable on the demo. Please try again later.";

/** Pure decision from an RPC result — unit-testable. */
export function evaluateRecallClaim(
  data: unknown,
  error: { message: string } | null,
  isDemo: boolean,
): RecallClaim {
  if (error) {
    return isDemo
      ? { allowed: false, status: 503, message: RECALL_UNAVAILABLE_MESSAGE }
      : { allowed: true };
  }
  if (data === "ok") return { allowed: true };
  if (data === "user_limit") {
    return { allowed: false, status: 429, message: RECALL_USER_LIMIT_MESSAGE };
  }
  if (data === "global_limit") {
    return {
      allowed: false,
      status: 429,
      message: RECALL_GLOBAL_LIMIT_MESSAGE,
    };
  }
  // Unexpected RPC payload: same fail-closed-for-demo rule as an error.
  return isDemo
    ? { allowed: false, status: 503, message: RECALL_UNAVAILABLE_MESSAGE }
    : { allowed: true };
}

export async function claimRecallUsage(
  supabase: SupabaseClient,
  isDemo: boolean,
): Promise<RecallClaim> {
  const { userLimit, globalLimit } = getRecallCaps();
  const { data, error } = await supabase.rpc("claim_recall_usage", {
    p_user_limit: userLimit,
    p_global_limit: globalLimit,
  });
  return evaluateRecallClaim(data, error, isDemo);
}
