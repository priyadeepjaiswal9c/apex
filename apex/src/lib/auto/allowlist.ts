/**
 * Auto-mode safety allowlist (P4). Auto mode may ONLY drive targets that are
 * explicitly safe sandboxes — never a real primary account or a live employer
 * portal (master-prompt rule: real-account runs stay in Human Review).
 *
 * The allowlist is deliberately tiny and additive. Anything not matched is
 * refused before a browser is even launched.
 */

/** Hosts (and file paths) auto mode is permitted to act on. */
export const ALLOWED_HOSTS = [
  "localhost",
  "127.0.0.1",
  // Public, purpose-built HTTP test sandboxes (no real accounts, no consequences):
  "httpbin.org",
  "the-internet.herokuapp.com",
];

/** Any extra hosts an operator opts into, comma-separated, via env. */
function envHosts(): string[] {
  return (process.env.APEX_AUTO_ALLOWED_HOSTS ?? "")
    .split(",")
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
}

export function allowedHosts(): string[] {
  return [...ALLOWED_HOSTS, ...envHosts()];
}

export type AllowCheck = { ok: true; reason: string } | { ok: false; reason: string };

/**
 * Decide whether auto mode may act on a URL. Accepts http(s) URLs on an
 * allowlisted host, and local file:// URLs pointing at the bundled mock form.
 */
export function checkAllowed(rawUrl: string): AllowCheck {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return { ok: false, reason: `not a valid URL: ${rawUrl}` };
  }

  if (url.protocol === "file:") {
    // Only the repo's own mock forms — never arbitrary local files.
    if (url.pathname.includes("/public/mock/") && url.pathname.endsWith(".html")) {
      return { ok: true, reason: "bundled local mock form" };
    }
    return { ok: false, reason: "file:// targets are limited to public/mock/*.html" };
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return { ok: false, reason: `unsupported protocol: ${url.protocol}` };
  }

  const host = url.hostname.toLowerCase();
  if (allowedHosts().includes(host)) {
    return { ok: true, reason: `allowlisted host: ${host}` };
  }
  return {
    ok: false,
    reason: `host "${host}" is not on the auto-mode allowlist. Real targets stay in the Human Review queue; add sandbox hosts via APEX_AUTO_ALLOWED_HOSTS.`,
  };
}
