import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/** Single-operator passcode auth with short-lived, opaque signed sessions. */

export const SESSION_COOKIE = "apex_session";
export const PASSCODE_HEADER = "x-apex-key";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

export type AuthConfiguration =
  | { mode: "enabled"; passcode: string; sessionSecret: string }
  | { mode: "dev-disabled" }
  | { mode: "misconfigured"; reason: string };

export function authConfiguration(): AuthConfiguration {
  const passcode = process.env.APEX_PASSCODE;
  const sessionSecret = process.env.APEX_SESSION_SECRET;
  if (passcode?.trim()) {
    if (!sessionSecret || sessionSecret.length < 32) {
      return {
        mode: "misconfigured",
        reason: "APEX_SESSION_SECRET must be a separate high-entropy value of at least 32 characters",
      };
    }
    return { mode: "enabled", passcode, sessionSecret };
  }
  if (process.env.NODE_ENV !== "production" && process.env.APEX_DEV_NO_AUTH === "true") {
    return { mode: "dev-disabled" };
  }
  return {
    mode: "misconfigured",
    reason: "APEX_PASSCODE is required unless APEX_DEV_NO_AUTH=true in development",
  };
}

export function isAuthEnabled(): boolean {
  return authConfiguration().mode === "enabled";
}

/** Compare arbitrary secrets without leaking their length or first mismatch. */
export function safeSecretEqual(input: string, expected: string): boolean {
  const inputDigest = createHash("sha256").update(input).digest();
  const expectedDigest = createHash("sha256").update(expected).digest();
  return timingSafeEqual(inputDigest, expectedDigest);
}

function signSession(unsigned: string, secret: string): Buffer {
  return createHmac("sha256", secret).update(unsigned).digest();
}

/** Issue a random opaque session id, signed independently from the passcode. */
export function issueSession(now = Date.now()): string {
  const config = authConfiguration();
  if (config.mode !== "enabled") throw new Error("APEX auth is not configured");
  const expiresAt = now + SESSION_MAX_AGE_SECONDS * 1_000;
  const sessionId = randomBytes(32).toString("base64url");
  const unsigned = `v1.${expiresAt}.${sessionId}`;
  const signature = signSession(unsigned, config.sessionSecret).toString("base64url");
  return `${unsigned}.${signature}`;
}

export function verifySession(token: string, now = Date.now()): boolean {
  const config = authConfiguration();
  if (config.mode !== "enabled") return false;
  const [version, expiresRaw, sessionId, signatureRaw, ...extra] = token.split(".");
  if (version !== "v1" || !expiresRaw || !sessionId || !signatureRaw || extra.length > 0) {
    return false;
  }
  const expiresAt = Number(expiresRaw);
  if (!Number.isSafeInteger(expiresAt) || expiresAt <= now) return false;
  const unsigned = `${version}.${expiresRaw}.${sessionId}`;
  const actual = Buffer.from(signatureRaw, "base64url");
  const expected = signSession(unsigned, config.sessionSecret);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/** True if the request carries a valid cookie or passcode header. */
export async function isAuthorized(req: {
  cookies: { get: (name: string) => { value: string } | undefined };
  headers: { get: (name: string) => string | null };
}): Promise<boolean> {
  const config = authConfiguration();
  if (config.mode === "dev-disabled") return true;
  if (config.mode !== "enabled") return false;

  const cookie = req.cookies.get(SESSION_COOKIE)?.value;
  if (cookie && verifySession(cookie)) return true;
  const header = req.headers.get(PASSCODE_HEADER);
  return Boolean(header && safeSecretEqual(header, config.passcode));
}
