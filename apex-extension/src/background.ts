/**
 * Service worker: the only place that talks to the APEX server.
 * Extension pages/content scripts message here; host_permissions on
 * localhost exempt these fetches from CORS.
 */

const DEFAULT_BASE = "http://localhost:3000";

interface ApiRequest {
  type: "api";
  path: string;
  method?: string;
  body?: unknown;
}

async function apiBase(): Promise<string> {
  const stored = await chrome.storage.sync.get("apexBase");
  return (stored.apexBase as string | undefined) ?? DEFAULT_BASE;
}

chrome.runtime.onMessage.addListener((message: ApiRequest, _sender, sendResponse) => {
  if (message.type !== "api") return;
  (async () => {
    try {
      const base = await apiBase();
      const res = await fetch(`${base}${message.path}`, {
        method: message.method ?? "GET",
        headers: message.body ? { "Content-Type": "application/json" } : undefined,
        body: message.body ? JSON.stringify(message.body) : undefined,
      });
      const data = await res.json().catch(() => null);
      sendResponse({ ok: res.ok, status: res.status, data });
    } catch (error) {
      sendResponse({
        ok: false,
        status: 0,
        data: {
          error: `APEX server unreachable — is it running? (${
            error instanceof Error ? error.message : "fetch failed"
          })`,
        },
      });
    }
  })();
  return true; // async sendResponse
});
