import Link from "next/link";
import { redirect } from "next/navigation";
import { signInAsDemo } from "@/app/actions";
import { PRODUCT_NAME, PRODUCT_TAGLINE } from "@/lib/constants";
import { getDemoLoginEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export const metadata = {
  title: "Banner Recall — private meeting memory",
  description:
    "Upload or record a meeting and get a speaker-labelled transcript, an evidence-grounded report, full-text search, and recall answers with citations.",
};

const GITHUB_URL = "https://github.com/mayormankind/banneroyor";

const STEPS = [
  {
    title: "Capture",
    body: "Upload an audio or video recording, or record in the browser with microphone and optional tab audio. Near-live transcription starts while you record.",
  },
  {
    title: "Transcribe",
    body: "A background worker normalizes the media, splits long recordings on silence, and produces a timestamped, speaker-labelled transcript.",
  },
  {
    title: "Report",
    body: "Summary, key points, decisions, action items, and open questions — each item linked back to the transcript evidence it came from.",
  },
  {
    title: "Recall",
    body: "Search every meeting, or ask a question in plain words. Answers cite the exact transcript moments they rely on, and say so when the evidence is not there.",
  },
];

const ENGINEERING = [
  {
    title: "Run-scoped results",
    body: "A failed reprocess never corrupts a good report. A new run only becomes visible after the whole pipeline validates, and duplicate queue deliveries are idempotent.",
  },
  {
    title: "Evidence, validated",
    body: "The model cites transcript indices it can see; the worker maps them to real segments and drops anything out of range. Recall citations are checked the same way.",
  },
  {
    title: "Private by design",
    body: "Row-level security on every table, recordings in a private bucket, short-lived signed playback URLs, and no service-role key in the web app.",
  },
  {
    title: "Honest limits",
    body: "Near-live means roughly 20–40 seconds behind, not instant. System audio capture is reliable on Chromium only. Provisional live text is labelled as such; the final pass is authoritative.",
  },
];

export default async function Home({ searchParams }: PageProps<"/">) {
  const params = await searchParams;
  const demoUnavailable = params.demo === "unavailable";
  const demoConfigured = getDemoLoginEnv() !== null;

  // Signed-in visitors go straight to their meetings. If Supabase env is
  // not configured yet, still render the landing page.
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) redirect("/meetings");
  } catch (e) {
    // redirect() throws a control-flow error that must propagate.
    if (
      typeof e === "object" &&
      e !== null &&
      "digest" in e &&
      String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")
    ) {
      throw e;
    }
    // Misconfigured deployment: fall through and render the overview.
  }

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between px-4">
          <span className="text-base font-semibold tracking-tight">
            {PRODUCT_NAME}
          </span>
          <nav aria-label="Main" className="flex items-center gap-2">
            <a
              href={GITHUB_URL}
              className="rounded-md px-3 py-1.5 text-sm text-muted hover:text-foreground"
            >
              GitHub
            </a>
            <Link
              href="/login"
              className="rounded-md border border-border px-3 py-1.5 text-sm font-medium hover:bg-stone-50"
            >
              Sign in
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4">
        <section className="mx-auto max-w-3xl py-16 text-center sm:py-24">
          <p className="text-sm font-medium uppercase tracking-wide text-accent">
            Private meeting memory
          </p>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">
            {PRODUCT_TAGLINE}
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-muted sm:text-lg">
            Banner Recall turns a meeting recording into a speaker-labelled
            transcript and a report you can trust, then makes every decision
            and action item searchable and recallable later, with citations.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            {demoConfigured ? (
              <form action={signInAsDemo}>
                <button
                  type="submit"
                  className="rounded-md bg-accent px-5 py-2.5 text-sm font-medium text-white hover:bg-accent-strong"
                >
                  View live demo
                </button>
              </form>
            ) : (
              <button
                type="button"
                disabled
                className="cursor-not-allowed rounded-md bg-accent px-5 py-2.5 text-sm font-medium text-white opacity-50"
              >
                View live demo
              </button>
            )}
            <a
              href={GITHUB_URL}
              className="rounded-md border border-border bg-surface px-5 py-2.5 text-sm font-medium hover:bg-stone-50"
            >
              Read the code
            </a>
          </div>
          <p className="mt-3 text-sm text-muted">
            {demoConfigured
              ? "The demo is read-only, with sample meetings. No sign-up needed."
              : "The live demo is not configured on this deployment yet."}
          </p>
          {demoUnavailable && (
            <p role="alert" className="mt-3 text-sm text-danger">
              The demo could not be opened just now. Please try again later.
            </p>
          )}
        </section>

        <section aria-labelledby="how-heading" className="pb-16">
          <h2
            id="how-heading"
            className="mb-6 text-xl font-semibold tracking-tight"
          >
            How it works
          </h2>
          <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((step, i) => (
              <li
                key={step.title}
                className="rounded-lg border border-border bg-surface p-5"
              >
                <p className="font-mono text-xs text-accent">
                  {String(i + 1).padStart(2, "0")}
                </p>
                <h3 className="mt-2 font-medium">{step.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-muted">
                  {step.body}
                </p>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="engineering-heading" className="pb-20">
          <h2
            id="engineering-heading"
            className="mb-6 text-xl font-semibold tracking-tight"
          >
            Built like a system, not a demo script
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {ENGINEERING.map((item) => (
              <article
                key={item.title}
                className="rounded-lg border border-border bg-surface p-5"
              >
                <h3 className="font-medium">{item.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-muted">
                  {item.body}
                </p>
              </article>
            ))}
          </div>
          <p className="mt-6 max-w-3xl text-sm leading-relaxed text-muted">
            Stack: Next.js and TypeScript on Vercel, a Python worker consuming
            a Postgres queue (PGMQ) with FFmpeg and OpenAI diarized
            transcription, and Supabase Postgres, Auth, and private Storage
            underneath. The architecture, capture design, and near-live
            transcription notes are documented in the repository.
          </p>
        </section>
      </main>

      <footer className="border-t border-border bg-surface">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-sm text-muted">
          <span>
            {PRODUCT_NAME} — {PRODUCT_TAGLINE}
          </span>
          <a href={GITHUB_URL} className="text-accent hover:underline">
            github.com/mayormankind/banneroyor
          </a>
        </div>
      </footer>
    </div>
  );
}
