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

async function apiConfig(): Promise<{ base: string; passcode?: string }> {
  const stored = await chrome.storage.sync.get(["apexBase", "apexPasscode"]);
  return {
    base: (stored.apexBase as string | undefined) ?? DEFAULT_BASE,
    passcode: (stored.apexPasscode as string | undefined) || undefined,
  };
}

chrome.runtime.onMessage.addListener((message: ApiRequest, _sender, sendResponse) => {
  if (message.type !== "api") return;
  (async () => {
    try {
      const { base, passcode } = await apiConfig();
      const headers: Record<string, string> = {};
      if (message.body) headers["Content-Type"] = "application/json";
      if (passcode) headers["x-apex-key"] = passcode;
      const res = await fetch(`${base}${message.path}`, {
        method: message.method ?? "GET",
        headers,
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
