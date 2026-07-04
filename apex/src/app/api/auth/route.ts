import { z } from "zod";
import { SESSION_COOKIE, isAuthEnabled, sessionToken } from "@/lib/auth";

/**
 * Passcode login (P4). POST a passcode → sets an httpOnly session cookie.
 * DELETE clears it. When auth is disabled (no APEX_PASSCODE) login is a no-op.
 */

const LoginSchema = z.object({ passcode: z.string().min(1) });

export async function POST(request: Request) {
  if (!isAuthEnabled()) {
    return Response.json({ ok: true, authDisabled: true });
  }
  const parsed = LoginSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Passcode required" }, { status: 400 });
  }
  if (parsed.data.passcode !== process.env.APEX_PASSCODE) {
    return Response.json({ error: "Incorrect passcode" }, { status: 401 });
  }
  const token = await sessionToken(parsed.data.passcode);
  const res = Response.json({ ok: true });
  res.headers.set(
    "Set-Cookie",
    `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 30}${process.env.NODE_ENV === "production" ? "; Secure" : ""}`,
  );
  return res;
}

export async function DELETE() {
  const res = Response.json({ ok: true });
  res.headers.set("Set-Cookie", `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
  return res;
}
