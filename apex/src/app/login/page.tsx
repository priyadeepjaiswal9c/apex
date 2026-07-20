"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

export function safeNextPath(value: string | null): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return "/";
  }
  try {
    const base = new URL("http://apex.local");
    const resolved = new URL(value, base);
    return resolved.origin === base.origin ? `${resolved.pathname}${resolved.search}${resolved.hash}` : "/";
  } catch {
    return "/";
  }
}

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [passcode, setPasscode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await fetch("/api/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ passcode }),
    });
    if (res.ok) {
      router.push(safeNextPath(params.get("next")));
      router.refresh();
    } else {
      const body = await res.json().catch(() => ({}));
      setError(body.error ?? "Login failed");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="w-full max-w-sm">
      <div className="mb-2 font-mono text-xs uppercase tracking-widest text-ink-300">APEX</div>
      <h1 className="mb-1 font-display text-3xl text-paper">Operator access</h1>
      <p className="mb-6 text-sm text-paper-dim">Enter your passcode to continue.</p>
      <input
        type="password"
        autoFocus
        value={passcode}
        onChange={(e) => setPasscode(e.target.value)}
        placeholder="passcode"
        className="w-full rounded-md border border-white/10 bg-ink-850 px-3 py-2.5 font-mono text-paper placeholder:text-ink-500"
      />
      {error && <p className="mt-2 text-sm text-rose">{error}</p>}
      <button
        type="submit"
        disabled={busy || !passcode}
        className="mt-4 w-full rounded-md bg-amber px-4 py-2.5 font-semibold text-ink-950 disabled:opacity-40"
      >
        {busy ? "Verifying…" : "Enter"}
      </button>
    </form>
  );
}

export default function LoginPage() {
  return (
    <main className="grid-atmosphere flex min-h-screen items-center justify-center px-6">
      <Suspense fallback={null}>
        <LoginForm />
      </Suspense>
    </main>
  );
}
