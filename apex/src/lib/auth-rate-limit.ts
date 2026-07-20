interface AttemptState {
  failures: number;
  blockedUntil: number;
  lastSeen: number;
}

const attempts = new Map<string, AttemptState>();
const MAX_ENTRIES = 5_000;
const MAX_BACKOFF_MS = 15 * 60_000;

function prune(now: number) {
  if (attempts.size < MAX_ENTRIES) return;
  for (const [ip, state] of attempts) {
    if (state.blockedUntil <= now && now - state.lastSeen > MAX_BACKOFF_MS) attempts.delete(ip);
  }
  while (attempts.size >= MAX_ENTRIES) {
    const oldest = attempts.keys().next().value as string | undefined;
    if (!oldest) break;
    attempts.delete(oldest);
  }
}

export function loginRateLimit(ip: string, now = Date.now()): { allowed: boolean; retryAfter: number } {
  const state = attempts.get(ip);
  if (!state || state.blockedUntil <= now) return { allowed: true, retryAfter: 0 };
  return { allowed: false, retryAfter: Math.max(1, Math.ceil((state.blockedUntil - now) / 1_000)) };
}

export function recordLoginFailure(ip: string, now = Date.now()): number {
  prune(now);
  const previous = attempts.get(ip);
  const failures = (previous?.failures ?? 0) + 1;
  const backoffMs = Math.min(MAX_BACKOFF_MS, 1_000 * 2 ** Math.min(failures - 1, 10));
  attempts.delete(ip);
  attempts.set(ip, { failures, blockedUntil: now + backoffMs, lastSeen: now });
  return Math.ceil(backoffMs / 1_000);
}

export function clearLoginFailures(ip: string) {
  attempts.delete(ip);
}

export function requestIp(request: Request): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    "unknown"
  );
}
