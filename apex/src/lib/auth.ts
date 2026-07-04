/**
 * Single-user passcode auth (P4 productize). Deliberately minimal: one operator,
 * one passcode. When APEX_PASSCODE is unset (local dev) auth is disabled.
 *
 * Uses Web Crypto only, so the same helper runs in the edge proxy and in Node
 * route handlers. The session cookie stores a SHA-256 of the passcode — the
 * passcode itself is never persisted or sent back.
 */

export const SESSION_COOKIE = "apex_session";
/** Header alternative for programmatic clients (the extension, ODYSSEY fetches). */
export const PASSCODE_HEADER = "x-apex-key";

export function isAuthEnabled(): boolean {
  return Boolean(process.env.APEX_PASSCODE);
}

export async function sessionToken(passcode: string): Promise<string> {
  const bytes = new TextEncoder().encode(`apex:${passcode}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Expected session token for the configured passcode, or null if auth is off. */
export async function expectedToken(): Promise<string | null> {
  const passcode = process.env.APEX_PASSCODE;
  return passcode ? sessionToken(passcode) : null;
}

/** True if the request carries a valid cookie or passcode header. */
export async function isAuthorized(req: {
  cookies: { get: (name: string) => { value: string } | undefined };
  headers: { get: (name: string) => string | null };
}): Promise<boolean> {
  const expected = await expectedToken();
  if (!expected) return true; // auth disabled
  const cookie = req.cookies.get(SESSION_COOKIE)?.value;
  if (cookie && cookie === expected) return true;
  const header = req.headers.get(PASSCODE_HEADER);
  if (header && (await sessionToken(header)) === expected) return true;
  return false;
}
