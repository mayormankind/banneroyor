import { MEETING_STATUS_LABEL } from "@/lib/constants";

const STYLE: Record<string, string> = {
  draft: "bg-accent-soft/70 text-muted",
  uploading: "bg-sky-100 text-sky-800",
  uploaded: "bg-sky-100 text-sky-800",
  queued: "bg-amber-100 text-amber-800",
  processing: "bg-amber-100 text-amber-800",
  completed: "bg-accent-soft text-accent-strong",
  failed: "bg-red-100 text-red-800",
  deleting: "bg-accent-soft/70 text-muted",
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${STYLE[status] ?? STYLE.draft}`}
    >
      {MEETING_STATUS_LABEL[status] ?? status}
    </span>
  );
}
