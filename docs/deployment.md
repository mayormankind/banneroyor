# Deployment

Three deployables: Supabase project, Vercel (web), Render (worker).

## Supabase

1. Create a project at supabase.com (or use local for dev).
2. Apply migrations:

   ```bash
   supabase link --project-ref <ref>
   supabase db push          # applies supabase/migrations/*
   ```

   This creates all tables, RLS policies, the private `meeting-recordings`
   bucket, the `meeting-processing` PGMQ queue, and all RPCs.

3. Verify: in the dashboard, confirm the bucket exists and is **private**,
   `pgmq.list_queues()` returns `meeting-processing`, and RLS is enabled on all
   public tables.
4. Auth: enable Email provider; set Site URL to the deployed origin; add
   `https://<domain>/auth/callback` to redirect URLs. **Disable public
   sign-up** (Authentication → Providers → Email → "Allow new users to sign
   up" off): accounts are admin-created only, and the login page no longer
   offers sign-up. Hiding the UI alone is not a control.
5. Apply migration `0013` before creating any demo account (see Demo mode).

## Vercel (apps/web)

- Import the repo; set **Root Directory** to `apps/web`.
- Build command `npm run build`, install `npm install` (defaults work).
- Environment variables:

  | Var | Value |
  | --- | ----- |
  | `NEXT_PUBLIC_SUPABASE_URL` | project URL |
  | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon key |
  | `OPENAI_API_KEY` | for recall answers |
  | `OPENAI_RECALL_MODEL` | e.g. `gpt-4o-mini` |
  | `MAX_UPLOAD_BYTES` | e.g. `2147483648` |
  | `MEDIA_URL_TTL_SECONDS` | e.g. `600` |
  | `RECALL_DAILY_USER_LIMIT` | e.g. `50` (per account per UTC day) |
  | `RECALL_DAILY_GLOBAL_LIMIT` | e.g. `200` (all accounts per UTC day) |
  | `DEMO_USER_EMAIL` | demo login, server-only; empty hides the demo button |
  | `DEMO_USER_PASSWORD` | demo login, server-only; never `NEXT_PUBLIC_` |

  Do **not** set `SUPABASE_SERVICE_ROLE_KEY` on Vercel: no web code path
  needs it, and keeping it out of the web deployment limits blast radius.

- No long-running work happens in Vercel functions; processing is always
  queued to the worker.

## Render (apps/worker)

Create a **Background Worker**:

- Runtime: Docker
- Dockerfile path: `apps/worker/Dockerfile` (installs ffmpeg + Python deps)
- Start command: baked in (`python -m app.main`)
- Environment variables:

  | Var | Value |
  | --- | ----- |
  | `WORKER_ENV` | `production` |
  | `SUPABASE_URL` | project URL |
  | `SUPABASE_SERVICE_ROLE_KEY` | service-role key (secret) |
  | `SUPABASE_STORAGE_BUCKET` | `meeting-recordings` |
  | `QUEUE_NAME` | `meeting-processing` |
  | `OPENAI_API_KEY` | secret |
  | `OPENAI_TRANSCRIPTION_MODEL` | `gpt-4o-transcribe-diarize` |
  | `OPENAI_INTELLIGENCE_MODEL` | `gpt-4o-mini` |
  | `MAX_JOB_ATTEMPTS` | `4` |
  | `WORKER_CONCURRENCY` | `1` (raise with plan size) |
  | `QUEUE_VISIBILITY_TIMEOUT_SECONDS` | `900` |
  | `TRANSCRIBE_CHUNK_SECONDS` | `600` |

- Health: the process is a poll loop; Render restarts on exit. Graceful
  shutdown on SIGTERM finishes in-flight messages.
- Recovery: failed messages land in `pgmq.a_meeting-processing`; requeue via
  `request_meeting_retry` (UI) or `enqueue_meeting_job` (SQL).

## Demo mode (Phase 1: visible proof, no standing worker)

Goal: a public, read-only demo with seeded sample meetings, without a
continuously running worker or a public upload pipeline to abuse.

1. Apply migrations including `0013` (demo guards + recall caps).
2. Decide the Supabase project: use a **separate project** for the public
   demo if the existing one holds personal meetings; reuse it only if it is
   empty or test-only. Note the free tier pauses after about a week of low
   activity — a keepalive or a paid plan keeps the demo awake.
3. Create the demo user as admin (service role / dashboard) with
   `app_metadata` set to `{"role": "demo"}` and a confirmed email. Set
   `DEMO_USER_EMAIL` / `DEMO_USER_PASSWORD` on Vercel (server-only). The
   landing page then shows a one-click "View live demo" button; the
   password is never published or sent to the browser.
4. Seed the sample meetings with `apps/worker/scripts/seed_demo.py`
   (`--dry-run` first). It creates/refreshes the demo user, uploads
   synthetic sample audio you provide in `scripts/demo-audio/`, and enqueues
   real processing; run a worker once (locally or temporarily on Render,
   then stop it) so transcripts and reports are genuine pipeline output.
   The script is idempotent and `--reset` re-seeds from scratch. It reads
   secrets from the local environment only and must be run by hand.
5. Use a dedicated OpenAI key for the demo deployment with a hard monthly
   budget cap as the final backstop. Recall stays live within the daily
   caps; uploads, recording, edits, and deletes are refused for demo in
   the UI, server actions, RLS, triggers, and storage policies.
6. Verify as a stranger: landing → demo login → meetings → report →
   search → recall with citations → confirm create/upload/edit/delete and
   sign-up are blocked → confirm the recall cap message appears at the
   limit.

Phase 2 (only if visitors should try uploads): run the Render worker
always-on, cap demo upload size and daily uploads, and auto-reset demo
uploads. That is a deliberate cost/abuse decision, not a default.

## OpenAI

- `gpt-4o-transcribe-diarize` — diarized transcription (Transcription API,
  `response_format=diarized_json`, `chunking_strategy=auto`).
- `gpt-4o-mini` (default) — structured intelligence + recall. Configure via
  `OPENAI_INTELLIGENCE_MODEL` / `OPENAI_RECALL_MODEL`.
- Provider file-size ceiling used for chunking decisions: ~24 MB per request
  (`TRANSCRIBE_MAX_FILE_BYTES`); audio is also split at ~10-minute boundaries
  on silence points.
