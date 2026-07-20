export const STATUS_ORDER = [
  "DISCOVERED",
  "TAILORING",
  "FAILED",
  "READY",
  "SUBMITTED",
  "INTERVIEW",
  "OFFER",
  "ACCEPTED",
  "REJECTED",
  "WITHDRAWN",
] as const;

export type AppStatusValue = (typeof STATUS_ORDER)[number];

export const STATUS_META: Record<
  AppStatusValue,
  { label: string; dot: string; text: string; pulse?: boolean }
> = {
  DISCOVERED: { label: "discovered", dot: "bg-ink-300", text: "text-ink-300" },
  TAILORING: { label: "tailoring", dot: "bg-amber", text: "text-amber", pulse: true },
  FAILED: { label: "failed", dot: "bg-rose", text: "text-rose" },
  READY: { label: "ready", dot: "bg-lime", text: "text-lime" },
  SUBMITTED: { label: "submitted", dot: "bg-sky", text: "text-sky" },
  INTERVIEW: { label: "interview", dot: "bg-violet", text: "text-violet" },
  OFFER: { label: "offer", dot: "bg-emerald", text: "text-emerald" },
  ACCEPTED: { label: "accepted", dot: "bg-emerald", text: "text-emerald" },
  REJECTED: { label: "rejected", dot: "bg-rose", text: "text-rose" },
  WITHDRAWN: { label: "withdrawn", dot: "bg-ink-500", text: "text-ink-500" },
};

export function StatusBadge({ status }: { status: string }) {
  const meta = STATUS_META[status as AppStatusValue] ?? STATUS_META.DISCOVERED;
  return (
    <span
      className={`inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.12em] ${meta.text}`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${meta.dot} ${meta.pulse ? "pulse-dot" : ""}`}
      />
      {meta.label}
    </span>
  );
}

export const DOMAIN_LABEL: Record<string, string> = {
  HACKATHON: "hackathon",
  INTERNSHIP: "internship",
  JOB: "job",
};
