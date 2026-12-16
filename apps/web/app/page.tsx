import Link from "next/link";
import { redirect } from "next/navigation";
import { signInAsDemo } from "@/app/actions";
import { PRODUCT_TAGLINE } from "@/lib/constants";
import { getDemoLoginEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { BrandLockup, BrandMark } from "@/components/brand";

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
<BrandLockup />
          <nav aria-label="Main" className="flex items-center gap-2">
            <a
              href={GITHUB_URL}
              className="rounded-md px-3 py-1.5 text-sm text-muted hover:text-foreground"
            >
              GitHub
            </a>
            <Link
              href="/login"
              className="rounded-md border border-border px-3 py-1.5 text-sm font-medium hover:bg-accent-soft/50"
            >
              Sign in
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4">
        <section className="grid items-center gap-12 py-14 sm:py-20 lg:grid-cols-[1.05fr_0.95fr]">
          <div>
          <p className="flex items-center gap-2 text-sm font-medium uppercase tracking-[0.18em] text-accent">
            <span aria-hidden className="inline-block h-px w-8 bg-accent" />
            Private meeting memory
          </p>
          <h1 className="mt-4 font-display text-4xl font-semibold leading-[1.08] tracking-tight sm:text-6xl">
            {PRODUCT_TAGLINE}
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-muted sm:text-lg">
            Banner Recall turns a meeting recording into a speaker-labelled
            transcript and a report you can trust, then makes every decision
            and action item searchable and recallable later, with citations.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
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
              className="rounded-md border border-border bg-surface px-5 py-2.5 text-sm font-medium hover:bg-accent-soft/50"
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
          </div>

          <figure
            aria-label="Sample recall answer from the demo meetings"
            className="relative rounded-2xl border border-border bg-surface p-5 shadow-[0_24px_60px_-32px_rgba(33,29,51,0.45)] sm:p-6"
          >
            <div
              aria-hidden
              className="absolute -top-3 left-6 rounded-full bg-ink px-3 py-1 text-xs font-medium text-[#fff7ed]"
            >
              From the sample demo
            </div>
            <div className="flex items-start justify-between gap-3 pt-1">
              <div>
                <p className="text-xs font-medium uppercase tracking-[0.16em] text-muted">
                  Recall
                </p>
                <p className="mt-1 font-display text-lg font-semibold leading-snug">
                  What did we decide about pagination?
                </p>
              </div>
              <BrandMark className="h-9 w-9 shrink-0" />
            </div>
            <p className="mt-4 text-sm leading-relaxed">
              The team chose{" "}
              <mark>cursor pagination</mark> for the API. Ben owns the launch
              checklist by Friday, and rate limits stayed an open question.
            </p>
            <figcaption className="mt-5 space-y-2 border-t border-border pt-4 text-xs">
              <p className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-accent-soft px-2 py-0.5 font-medium text-accent-strong">
                  Decision · cited
                </span>
                <span className="text-muted">
                  [Sample] Product planning: pagination and launch
                </span>
              </p>
              <p className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-accent-soft px-2 py-0.5 font-medium text-accent-strong">
                  Action item · cited
                </span>
                <span className="text-muted">
                  Ben — launch checklist, due Friday
                </span>
              </p>
              <p className="pt-1 text-muted">
                Every answer points back to the transcript moment it came
                from. Open the demo and ask it yourself.
              </p>
            </figcaption>
          </figure>
        </section>

        <section aria-labelledby="how-heading" className="pb-16">
          <h2
            id="how-heading"
            className="mb-6 font-display text-2xl font-semibold tracking-tight"
          >
            How it works
          </h2>
          <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((step, i) => (
              <li
                key={step.title}
                className="rounded-xl border border-border border-t-4 border-t-accent-soft bg-surface p-5"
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
            className="mb-6 font-display text-2xl font-semibold tracking-tight"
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
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <BrandLockup markClassName="h-6 w-6" textClassName="text-sm" />
            <span aria-hidden>·</span>
            <span>
              Built by{" "}
              <a
                href="https://mayowamakinde.dev"
                className="font-medium text-accent hover:underline"
              >
                Mayowa Makinde
              </a>
            </span>
          </span>
          <a href={GITHUB_URL} className="text-accent hover:underline">
            github.com/mayormankind/banneroyor
          </a>
        </div>
      </footer>
    </div>
  );
}
