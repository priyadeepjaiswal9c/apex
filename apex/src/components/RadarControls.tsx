"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function RefreshRadar() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  async function refresh() {
    setBusy(true);
    setNote("scanning sources…");
    try {
      const res = await fetch("/api/radar", { method: "POST" });
      const body = await res.json();
      const total = body.results?.reduce(
        (sum: number, r: { upserted: number }) => sum + r.upserted,
        0,
      );
      const errors = body.results?.filter((r: { error?: string }) => r.error) ?? [];
      setNote(
        `${total} opportunities from ${body.results?.length ?? 0} sources` +
          (errors.length ? ` (${errors.length} source${errors.length > 1 ? "s" : ""} failed)` : ""),
      );
      router.refresh();
    } catch {
      setNote("scan failed — is the network up?");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex items-center gap-3">
      {note && <span className="font-mono text-[11px] text-ink-300">{note}</span>}
      <button
        onClick={refresh}
        disabled={busy}
        className="rounded-sm bg-amber px-4 py-2 text-[12px] font-semibold uppercase tracking-[0.1em] text-ink-950 transition hover:bg-amber-bright disabled:opacity-40"
      >
        {busy ? "Scanning…" : "Scan sources"}
      </button>
    </div>
  );
}

export function TrackButton({ opportunityId }: { opportunityId: string }) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "working" | "error">("idle");

  async function track() {
    setState("working");
    try {
      const res = await fetch("/api/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ opportunityId }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error);
      router.push(`/applications/${body.application.id}`);
      router.refresh();
    } catch {
      setState("error");
    }
  }

  return (
    <button
      onClick={track}
      disabled={state === "working"}
      className="hairline shrink-0 rounded-sm border px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.12em] text-amber transition hover:bg-ink-800 disabled:opacity-50"
    >
      {state === "working" ? "tailoring…" : state === "error" ? "retry" : "track + tailor"}
    </button>
  );
}
