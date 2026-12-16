import Link from "next/link";
import { NewMeetingForm } from "@/components/new-meeting-form";
import { getMaxUploadBytes } from "@/lib/env";
import { isDemoUser, DEMO_READ_ONLY_MESSAGE } from "@/lib/demo";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "New meeting" };

export default async function NewMeetingPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (isDemoUser(user)) {
    return (
      <div className="mx-auto max-w-2xl">
        <h1 className="mb-6 font-display text-2xl font-semibold tracking-tight">
          New meeting
        </h1>
        <div className="rounded-lg border border-border bg-surface p-6 text-sm">
          <p className="font-medium">Read-only demo</p>
          <p className="mt-1 text-muted">{DEMO_READ_ONLY_MESSAGE}</p>
          <p className="mt-3">
            <Link href="/meetings" className="text-accent hover:underline">
              Browse the sample meetings instead
            </Link>
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="mb-6 font-display text-2xl font-semibold tracking-tight">New meeting</h1>
      <NewMeetingForm maxUploadBytes={getMaxUploadBytes()} />
    </div>
  );
}
