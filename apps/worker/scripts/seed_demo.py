"""Seed (or reset) the public read-only demo account and its sample meetings.

Preparation only until Mayowa runs it deliberately: this script creates an
auth user and writes data, so it must be run by hand with real credentials
in the local environment. Nothing here runs automatically.

How it works
------------
- Reads SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, DEMO_USER_EMAIL and
  DEMO_USER_PASSWORD from the environment or apps/worker/.env. Secrets are
  never printed or committed.
- Ensures the demo user exists with app_metadata {"role": "demo"} (the
  read-only role enforced by migration 0013). Apply 0013 first.
- For each sample meeting below, uploads a synthetic audio file through
  the service role and enqueues real processing, so transcripts and
  reports are genuine pipeline output, not fixtures. A worker must be
  running (locally or temporarily on Render) to process the queue; use
  --wait to watch for completion.
- Idempotent: sample meetings are matched by their "[Sample]" titles.
  Completed ones are skipped; --reset deletes sample meetings and their
  storage objects first, then re-seeds.

Audio files are not in the repo. Provide one file per sample in
--audio-dir (default scripts/demo-audio/), named after the sample slug,
e.g. product-planning.mp3. Generate them with any TTS tool from the
scripted dialogues in SAMPLE_MEETINGS, or record them. Content is
synthetic and labelled as sample data in every title and description.

Usage (from apps/worker, venv active, .env populated):
    python scripts/seed_demo.py --dry-run
    python scripts/seed_demo.py --audio-dir scripts/demo-audio --wait 900
    python scripts/seed_demo.py --reset --audio-dir scripts/demo-audio
"""

import argparse
import os
import sys
import time
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BUCKET_DEFAULT = "meeting-recordings"
SAMPLE_PREFIX = "[Sample] "

SAMPLE_MEETINGS = [
    {
        "slug": "product-planning",
        "title": f"{SAMPLE_PREFIX}Product planning: pagination and launch",
        "description": (
            "Sample data for the Banner Recall demo. Synthetic meeting "
            "about API pagination, launch timing, and ownership."
        ),
        "participants": ["Ada", "Ben", "Chidi"],
        "script": [
            ("Ada", "Let us decide the pagination approach for the meetings API."),
            ("Ben", "Cursor pagination is safer for large lists. Offset breaks "
                    "when new meetings arrive while paging."),
            ("Chidi", "Agreed. I will switch the endpoint to cursor pagination "
                      "and update the client this week."),
            ("Ada", "Decision made: cursor pagination. Ben, can you own the "
                    "launch checklist?"),
            ("Ben", "Yes. I will draft the checklist by Friday and share it "
                    "for review."),
            ("Chidi", "Open question: do we need rate limits before launch, "
                      "or can that follow in the next release?"),
        ],
    },
    {
        "slug": "customer-interview",
        "title": f"{SAMPLE_PREFIX}Customer interview: finding past decisions",
        "description": (
            "Sample data for the Banner Recall demo. Synthetic interview "
            "about searching old meeting decisions."
        ),
        "participants": ["Ada", "Funmi"],
        "script": [
            ("Ada", "What is hardest about finding decisions from past meetings?"),
            ("Funmi", "Notes live in five places. By the time we search, "
                      "nobody remembers which meeting decided it."),
            ("Ada", "Would citations back to the exact moment help?"),
            ("Funmi", "Yes. If the answer shows who said it and when, the "
                      "team will trust it."),
            ("Ada", "We will prioritise cited recall answers in the next "
                    "iteration."),
        ],
    },
    {
        "slug": "weekly-standup",
        "title": f"{SAMPLE_PREFIX}Weekly standup",
        "description": (
            "Sample data for the Banner Recall demo. Synthetic standup "
            "with blockers and action items."
        ),
        "participants": ["Ben", "Chidi", "Funmi"],
        "script": [
            ("Ben", "Yesterday I finished the upload progress indicator. "
                    "Today I am wiring retry for failed jobs."),
            ("Chidi", "I am blocked on the staging database password. "
                      "Funmi, can you rotate it?"),
            ("Funmi", "I will rotate it this afternoon and confirm in the "
                      "team channel."),
            ("Ben", "Action item for me: add a test for duplicate queue "
                    "deliveries before Thursday."),
        ],
    },
]

MIME_BY_SUFFIX = {
    ".mp3": "audio/mpeg",
    ".m4a": "audio/mp4",
    ".wav": "audio/wav",
    ".mp4": "video/mp4",
    ".webm": "audio/webm",
    ".ogg": "audio/ogg",
}


def load_env() -> dict[str, str]:
    env: dict[str, str] = {}
    env_file = ROOT / ".env"
    if env_file.exists():
        for line in env_file.read_text().splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, _, value = line.partition("=")
            env[key.strip()] = value.strip().strip('"').strip("'")
    # Real environment wins over the file.
    for key in (
        "SUPABASE_URL",
        "SUPABASE_SERVICE_ROLE_KEY",
        "SUPABASE_STORAGE_BUCKET",
        "DEMO_USER_EMAIL",
        "DEMO_USER_PASSWORD",
    ):
        if os.environ.get(key):
            env[key] = os.environ[key]
    return env


def find_demo_user(admin, email: str):
    """Return the existing auth user for email, or None (paged list)."""
    page = 1
    while True:
        users = admin.auth.admin.list_users(page=page, per_page=200)
        batch = users if isinstance(users, list) else getattr(users, "users", [])
        for user in batch:
            if (user.email or "").lower() == email.lower():
                return user
        if len(batch) < 200:
            return None
        page += 1


def ensure_demo_user(admin, email: str, password: str) -> str:
    existing = find_demo_user(admin, email)
    if existing is None:
        created = admin.auth.admin.create_user(
            {
                "email": email,
                "password": password,
                "email_confirm": True,
                "app_metadata": {"role": "demo"},
                "user_metadata": {"display_name": "Demo"},
            }
        )
        print(f"Created demo user {email}")
        return created.user.id
    # Keep credentials and role in sync with the deployment env vars.
    admin.auth.admin.update_user_by_id(
        existing.id,
        {
            "password": password,
            "email_confirm": True,
            "app_metadata": {**(existing.app_metadata or {}), "role": "demo"},
        },
    )
    print(f"Demo user {email} already exists; role/password refreshed")
    return existing.id


def sample_meetings(admin, owner_id: str) -> list[dict]:
    res = (
        admin.table("meetings")
        .select("id,title,status")
        .eq("owner_id", owner_id)
        .like("title", f"{SAMPLE_PREFIX}%")
        .execute()
    )
    return res.data or []


def reset_samples(admin, bucket: str, owner_id: str) -> None:
    for meeting in sample_meetings(admin, owner_id):
        prefix = f"{owner_id}/{meeting['id']}"
        objects = admin.storage.from_(bucket).list(prefix)
        paths = [f"{prefix}/{o['name']}" for o in objects or [] if o.get("id")]
        if paths:
            admin.storage.from_(bucket).remove(paths)
        admin.table("meetings").delete().eq("id", meeting["id"]).execute()
        print(f"Reset: deleted sample meeting {meeting['title']!r}")


def seed_meeting(admin, bucket: str, owner_id: str, sample: dict, audio: Path) -> str:
    """Create one sample meeting and enqueue real processing (service role).

    The demo user cannot create meetings (migration 0013), and
    finalize_meeting_upload requires the owner JWT, so seeding mirrors its
    steps with the service role: meeting row, storage object, stepwise
    status transitions, processing job, queue message.
    """
    file_bytes = audio.read_bytes()
    mime = MIME_BY_SUFFIX.get(audio.suffix.lower(), "application/octet-stream")

    meeting = (
        admin.table("meetings")
        .insert(
            {
                "owner_id": owner_id,
                "title": sample["title"],
                "description": sample["description"],
                "source_type": "upload",
                "recording_consent_confirmed_at": "now()",
            }
        )
        .execute()
        .data[0]
    )
    meeting_id = meeting["id"]

    admin.table("participants").insert(
        [
            {
                "meeting_id": meeting_id,
                "owner_id": owner_id,
                "display_name": name,
            }
            for name in sample["participants"]
        ]
    ).execute()

    storage_path = f"{owner_id}/{meeting_id}/{uuid.uuid4()}-{audio.name}"
    admin.storage.from_(bucket).upload(
        storage_path, file_bytes, {"content-type": mime}
    )

    # Status machine only allows draft -> uploading -> uploaded -> queued.
    admin.table("meetings").update({"status": "uploading"}).eq(
        "id", meeting_id
    ).execute()
    admin.table("meetings").update(
        {
            "status": "uploaded",
            "source_file_path": storage_path,
            "source_file_name": audio.name,
            "source_mime_type": mime,
            "source_size_bytes": len(file_bytes),
        }
    ).eq("id", meeting_id).execute()

    run_id = str(uuid.uuid4())
    job = (
        admin.table("processing_jobs")
        .insert(
            {
                "meeting_id": meeting_id,
                "owner_id": owner_id,
                "job_type": "process_meeting",
                "status": "queued",
                "max_attempts": 4,
                "run_id": run_id,
                "idempotency_key": f"process:{meeting_id}:{run_id}",
            }
        )
        .execute()
        .data[0]
    )
    admin.table("meetings").update({"status": "queued"}).eq(
        "id", meeting_id
    ).execute()
    admin.rpc(
        "enqueue_meeting_job",
        {
            "p_meeting_id": meeting_id,
            "p_job_id": job["id"],
            "p_job_type": "process_meeting",
            "p_delay_seconds": 0,
        },
    ).execute()
    print(f"Seeded {sample['title']!r} (meeting {meeting_id}, job queued)")
    return meeting_id


def wait_for_completion(admin, meeting_ids: list[str], timeout: int) -> bool:
    deadline = time.time() + timeout
    pending = set(meeting_ids)
    while pending and time.time() < deadline:
        for meeting_id in list(pending):
            row = (
                admin.table("meetings")
                .select("title,status,failure_reason")
                .eq("id", meeting_id)
                .single()
                .execute()
                .data
            )
            if row["status"] in ("completed", "failed"):
                print(f"  {row['title']}: {row['status']}"
                      + (f" ({row['failure_reason']})" if row["failure_reason"] else ""))
                pending.discard(meeting_id)
        if pending:
            time.sleep(5)
    if pending:
        print(f"Timed out waiting for {len(pending)} meeting(s). "
              "Is a worker running?")
        return False
    return True


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--audio-dir", default=str(ROOT / "scripts" / "demo-audio"),
                    help="Directory with <slug>.mp3 sample audio files")
    ap.add_argument("--reset", action="store_true",
                    help="Delete existing sample meetings before seeding")
    ap.add_argument("--wait", type=int, default=0, metavar="SECONDS",
                    help="Wait for the worker to finish processing")
    ap.add_argument("--dry-run", action="store_true",
                    help="Print the plan and sample scripts; write nothing")
    args = ap.parse_args()

    if args.dry_run:
        print("Dry run — nothing will be written.\n")
        for sample in SAMPLE_MEETINGS:
            print(f"{sample['title']}")
            print(f"  audio: {Path(args.audio_dir) / (sample['slug'] + '.mp3')}")
            for speaker, line in sample["script"]:
                print(f"  {speaker}: {line}")
            print()
        return 0

    env = load_env()
    missing = [
        k for k in ("SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY",
                    "DEMO_USER_EMAIL", "DEMO_USER_PASSWORD")
        if not env.get(k)
    ]
    if missing:
        print(f"Missing env vars: {', '.join(missing)}. "
              "Set them in the environment or apps/worker/.env and re-run.")
        return 2

    audio_dir = Path(args.audio_dir)
    audio_files: dict[str, Path] = {}
    for sample in SAMPLE_MEETINGS:
        matches = sorted(audio_dir.glob(sample["slug"] + ".*"))
        matches = [m for m in matches if m.suffix.lower() in MIME_BY_SUFFIX]
        if not matches:
            print(f"No audio for {sample['slug']!r} in {audio_dir}. "
                  f"Expected e.g. {sample['slug']}.mp3 (see --dry-run).")
            return 2
        audio_files[sample["slug"]] = matches[0]

    from supabase import create_client

    admin = create_client(env["SUPABASE_URL"], env["SUPABASE_SERVICE_ROLE_KEY"])
    bucket = env.get("SUPABASE_STORAGE_BUCKET") or BUCKET_DEFAULT

    owner_id = ensure_demo_user(admin, env["DEMO_USER_EMAIL"],
                                env["DEMO_USER_PASSWORD"])

    if args.reset:
        reset_samples(admin, bucket, owner_id)

    existing = {m["title"]: m for m in sample_meetings(admin, owner_id)}
    seeded_ids: list[str] = []
    for sample in SAMPLE_MEETINGS:
        current = existing.get(sample["title"])
        if current and current["status"] == "completed":
            print(f"Skipping completed sample {sample['title']!r}")
            continue
        if current:
            print(f"Sample {sample['title']!r} exists with status "
                  f"{current['status']}; use --reset to re-seed it.")
            continue
        seeded_ids.append(
            seed_meeting(admin, bucket, owner_id, sample,
                         audio_files[sample["slug"]])
        )

    if args.wait and seeded_ids:
        print(f"Waiting up to {args.wait}s for processing "
              "(a worker must be running)...")
        if not wait_for_completion(admin, seeded_ids, args.wait):
            return 1
    elif seeded_ids:
        print("Jobs queued. Start a worker to process them, or re-run "
              "with --wait next time.")
    print("Done.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
