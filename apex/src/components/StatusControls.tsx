"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { STATUS_META, STATUS_ORDER, type AppStatusValue } from "./status";

export function StatusControls({
  applicationId,
  opportunityId,
  current,
}: {
  applicationId: string;
  opportunityId: string;
  current: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function setStatus(status: AppStatusValue) {
    if (busy || status === current) return;
    setBusy(true);
    try {
      await fetch(`/api/applications/${applicationId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function retryTailoring() {
    if (busy) return;
    setBusy(true);
    try {
      const response = await fetch("/api/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ opportunityId }),
      });
      if (!response.ok) throw new Error("Retry failed");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap gap-1.5">
      {current === "FAILED" && (
        <button
          onClick={retryTailoring}
          disabled={busy}
          className="rounded-sm bg-amber px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-950 disabled:opacity-50"
        >
          retry tailoring
        </button>
      )}
      {STATUS_ORDER.map((status) => {
        const meta = STATUS_META[status];
        const active = status === current;
        return (
          <button
            key={status}
            onClick={() => setStatus(status)}
            disabled={busy}
            className={`hairline rounded-sm border px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em] transition ${
              active
                ? `bg-ink-800 ${meta.text} border-white/20`
                : "text-ink-300 hover:bg-ink-850 hover:text-paper-dim"
            } disabled:opacity-50`}
          >
            {meta.label}
          </button>
        );
      })}
    </div>
  );
}
