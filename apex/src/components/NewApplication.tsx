"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type Phase = "idle" | "working" | "error";

const WORKING_STEPS = [
  "Reading the posting…",
  "Extracting requirements…",
  "Tailoring your résumé…",
  "Compiling LaTeX → PDF…",
];

export function NewApplication() {
  const router = useRouter();
  const [posting, setPosting] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [retryOpportunityId, setRetryOpportunityId] = useState<string | null>(null);

  async function submit() {
    if (posting.trim().length < 40 || phase === "working") return;
    setPhase("working");
    setError(null);
    setStep(0);
    const ticker = setInterval(
      () => setStep((s) => Math.min(s + 1, WORKING_STEPS.length - 1)),
      9000,
    );
    try {
      const res = await fetch("/api/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(retryOpportunityId ? { opportunityId: retryOpportunityId } : { posting }),
      });
      const body = await res.json();
      if (!res.ok) {
        if (body.retryable && body.opportunityId) setRetryOpportunityId(body.opportunityId);
        throw new Error(body.error ?? `Request failed (${res.status})`);
      }
      setPosting("");
      setRetryOpportunityId(null);
      setPhase("idle");
      router.push(`/applications/${body.application.id}`);
      router.refresh();
    } catch (err) {
      setPhase("error");
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      clearInterval(ticker);
    }
  }

  return (
    <section className="hairline rounded-sm border bg-ink-900/70 p-5">
      <div className="mb-3 flex items-baseline justify-between">
        <h2 className="font-mono text-[12px] uppercase tracking-[0.2em] text-paper-dim">
          New mission
        </h2>
        <span className="font-mono text-[11px] text-ink-500">
          posting in → tailored résumé out
        </span>
      </div>
      <textarea
        value={posting}
        onChange={(e) => {
          setPosting(e.target.value);
          setRetryOpportunityId(null);
        }}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === "Enter") submit();
        }}
        placeholder="Paste a job / internship / hackathon posting here — APEX extracts it, tailors your résumé, and compiles the PDF."
        rows={5}
        disabled={phase === "working"}
        className="hairline w-full resize-y rounded-sm border bg-ink-950/80 p-3 text-[14px] leading-relaxed text-paper placeholder:text-ink-500 disabled:opacity-60"
      />
      <div className="mt-3 flex items-center justify-between gap-4">
        <div className="min-h-5 flex-1">
          {phase === "working" && (
            <p className="font-mono text-[12px] text-amber">
              <span className="pulse-dot mr-2 inline-block h-1.5 w-1.5 rounded-full bg-amber align-middle" />
              {WORKING_STEPS[step]}
            </p>
          )}
          {phase === "error" && error && (
            <p className="whitespace-pre-wrap font-mono text-[12px] text-rose">{error}</p>
          )}
        </div>
        <button
          onClick={submit}
          disabled={phase === "working" || posting.trim().length < 40}
          className="shrink-0 rounded-sm bg-amber px-5 py-2 text-[13px] font-semibold uppercase tracking-[0.1em] text-ink-950 transition hover:bg-amber-bright disabled:cursor-not-allowed disabled:opacity-40"
        >
          {phase === "working" ? "Tailoring…" : "Tailor résumé"}
        </button>
      </div>
    </section>
  );
}
