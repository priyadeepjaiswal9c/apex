"use client";

import { useEffect, useState } from "react";

type SaveState = "idle" | "saving" | "saved" | "error";

export default function ProfilePage() {
  const [text, setText] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [state, setState] = useState<SaveState>("idle");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/profile")
      .then(async (response) => {
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(body.error ?? "Profile request failed");
        return body;
      })
      .then((body) => {
        setText(JSON.stringify(body.data, null, 2));
        setLoaded(true);
      })
      .catch((fetchError) => {
        setState("error");
        setError(fetchError instanceof Error ? fetchError.message : "Profile request failed");
        setLoaded(true);
      });
  }, []);

  async function save() {
    setState("saving");
    setError(null);
    try {
      const parsed = JSON.parse(text);
      const res = await fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Save failed");
      setText(JSON.stringify(body.data, null, 2));
      setState("saved");
      setTimeout(() => setState("idle"), 2000);
    } catch (err) {
      setState("error");
      setError(err instanceof Error ? err.message : "Invalid JSON");
    }
  }

  return (
    <div className="space-y-6">
      <div className="rise rise-1 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl leading-tight">
            Living <span className="italic text-amber">You</span>
          </h1>
          <p className="mt-1 text-[14px] text-paper-dim">
            The canonical career graph — every tailored résumé starts here.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <a
            href="/api/profile/pdf"
            target="_blank"
            className="hairline rounded-sm border px-4 py-2 font-mono text-[12px] uppercase tracking-[0.12em] text-paper-dim transition hover:text-amber"
          >
            preview pdf
          </a>
          <button
            onClick={save}
            disabled={!loaded || state === "saving"}
            className="rounded-sm bg-amber px-5 py-2 text-[13px] font-semibold uppercase tracking-[0.1em] text-ink-950 transition hover:bg-amber-bright disabled:opacity-40"
          >
            {state === "saving" ? "Saving…" : state === "saved" ? "Saved ✓" : "Save"}
          </button>
        </div>
      </div>

      {error && (
        <p className="rise font-mono text-[12px] text-rose">{error}</p>
      )}

      <div className="rise rise-2">
        {loaded ? (
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            spellCheck={false}
            rows={32}
            className="hairline w-full resize-y rounded-sm border bg-ink-900/70 p-4 font-mono text-[12.5px] leading-relaxed text-paper"
          />
        ) : (
          <div className="hairline rounded-sm border bg-ink-900/40 p-10 text-center">
            <p className="pulse-dot font-mono text-[12px] text-ink-300">loading profile…</p>
          </div>
        )}
      </div>
    </div>
  );
}
