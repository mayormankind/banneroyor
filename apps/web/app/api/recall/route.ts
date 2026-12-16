import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { answerQuestion } from "@/lib/recall";
import { isDemoUser } from "@/lib/demo";
import { claimRecallUsage } from "@/lib/recall-usage";

const bodySchema = z.object({
  question: z.string().trim().min(3).max(2000),
});

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let question: string;
  try {
    ({ question } = bodySchema.parse(await request.json()));
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  // Claim against the daily caps before any OpenAI spend. Demo fails
  // closed if the counter RPC is unavailable; the owner fails open until
  // migration 0013 is applied (see lib/recall-usage.ts).
  const claim = await claimRecallUsage(supabase, isDemoUser(user));
  if (!claim.allowed) {
    return NextResponse.json(
      { error: claim.message },
      { status: claim.status },
    );
  }

  try {
    const answer = await answerQuestion(supabase, question);
    return NextResponse.json(answer);
  } catch (e) {
    const message = e instanceof Error ? e.message : "";
    // Server-side diagnostics only: error name/message with anything that
    // looks like a credential scrubbed. Never log the question or keys.
    const scrubbed = message
      .replace(/sk-[A-Za-z0-9_-]+/g, "[redacted]")
      .replace(/Bearer\s+\S+/gi, "Bearer [redacted]")
      .slice(0, 300);
    console.error(
      `recall failed: ${e instanceof Error ? e.name : "UnknownError"}: ${scrubbed}`,
    );
    if (message.includes("OPENAI_API_KEY")) {
      return NextResponse.json(
        { error: "Recall is not configured on this deployment." },
        { status: 503 },
      );
    }
    return NextResponse.json(
      { error: "Recall failed. Please try again." },
      { status: 502 },
    );
  }
}
