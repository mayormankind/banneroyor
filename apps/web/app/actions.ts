"use server";

import { redirect } from "next/navigation";
import { getDemoLoginEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

/**
 * One-click demo sign-in. Credentials live only in server env vars
 * (DEMO_USER_EMAIL / DEMO_USER_PASSWORD) and are never sent to the
 * browser, so visitors cannot change the demo password or lock each
 * other out. The demo account itself is read-only (see lib/demo.ts and
 * migration 0013).
 */
export async function signInAsDemo() {
  const demo = getDemoLoginEnv();
  if (!demo) {
    redirect("/?demo=unavailable");
  }
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: demo.email,
    password: demo.password,
  });
  if (error) {
    redirect("/?demo=unavailable");
  }
  redirect("/meetings");
}
