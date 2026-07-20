import { z } from "zod";
import {
  SESSION_COOKIE,
  SESSION_MAX_AGE_SECONDS,
  authConfiguration,
  issueSession,
  safeSecretEqual,
} from "@/lib/auth";
import {
  clearLoginFailures,
  loginRateLimit,
  recordLoginFailure,
  requestIp,
} from "@/lib/auth-rate-limit";

const LoginSchema = z.object({ passcode: z.string().min(1).max(1_024) });

export async function POST(request: Request) {
  const config = authConfiguration();
  if (config.mode === "dev-disabled") {
    return Response.json({ ok: true, authDisabled: true });
  }
  if (config.mode !== "enabled") {
    console.error("APEX auth configuration error:", config.reason);
    return Response.json({ error: "Authentication is not configured" }, { status: 503 });
  }

  const ip = requestIp(request);
  const limit = loginRateLimit(ip);
  if (!limit.allowed) {
    return Response.json(
      { error: "Too many attempts. Try again later." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter) } },
    );
  }

  const parsed = LoginSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || !safeSecretEqual(parsed.data.passcode, config.passcode)) {
    const retryAfter = recordLoginFailure(ip);
    console.warn("APEX login failed", { ip, retryAfter });
    return Response.json({ error: parsed.success ? "Incorrect passcode" : "Passcode required" }, {
      status: parsed.success ? 401 : 400,
      headers: { "Retry-After": String(retryAfter) },
    });
  }

  clearLoginFailures(ip);
  const res = Response.json({ ok: true });
  res.headers.set(
    "Set-Cookie",
    `${SESSION_COOKIE}=${issueSession()}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_MAX_AGE_SECONDS}${process.env.NODE_ENV === "production" ? "; Secure" : ""}`,
  );
  return res;
}

export async function DELETE() {
  const res = Response.json({ ok: true });
  res.headers.set("Set-Cookie", `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
  return res;
}
