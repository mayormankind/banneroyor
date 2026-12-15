import { z } from "zod";

const publicEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1),
});

const serverEnvSchema = z.object({
  OPENAI_API_KEY: z.string().min(1),
  OPENAI_RECALL_MODEL: z.string().default("gpt-4o-mini"),
});

let cachedPublic: z.infer<typeof publicEnvSchema> | null = null;

export function getPublicEnv() {
  if (cachedPublic) return cachedPublic;
  const parsed = publicEnvSchema.safeParse({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  });
  if (!parsed.success) {
    throw new Error(
      "Missing or invalid public Supabase env vars. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.",
    );
  }
  cachedPublic = parsed.data;
  return parsed.data;
}

/** Server-only. Throws if the recall feature is not configured. */
export function getServerEnv() {
  const parsed = serverEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error("OPENAI_API_KEY is not configured on the web server.");
  }
  return parsed.data;
}

export function getMaxUploadBytes(): number {
  const raw = process.env.MAX_UPLOAD_BYTES;
  const n = raw ? Number(raw) : NaN;
  return Number.isFinite(n) && n > 0 ? n : 2_147_483_648;
}

export function getMediaUrlTtl(): number {
  const raw = process.env.MEDIA_URL_TTL_SECONDS;
  const n = raw ? Number(raw) : NaN;
  return Number.isFinite(n) && n > 0 ? n : 600;
}

function positiveIntEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  const n = raw ? Number(raw) : NaN;
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

/**
 * Daily recall caps (UTC day, enforced by the claim_recall_usage RPC in
 * migration 0013). The per-user cap is also the effective cap for the
 * shared demo account; the global cap bounds total OpenAI spend across
 * all accounts. Server-only — never NEXT_PUBLIC_.
 */
export function getRecallCaps(): { userLimit: number; globalLimit: number } {
  return {
    userLimit: positiveIntEnv("RECALL_DAILY_USER_LIMIT", 50),
    globalLimit: positiveIntEnv("RECALL_DAILY_GLOBAL_LIMIT", 200),
  };
}

/**
 * One-click demo login credentials, server-only. Returns null when the
 * demo is not configured on this deployment, so the landing page can hide
 * the demo button instead of failing. Never expose these to the browser.
 */
export function getDemoLoginEnv(): { email: string; password: string } | null {
  const email = process.env.DEMO_USER_EMAIL?.trim();
  const password = process.env.DEMO_USER_PASSWORD;
  if (!email || !password) return null;
  return { email, password };
}
