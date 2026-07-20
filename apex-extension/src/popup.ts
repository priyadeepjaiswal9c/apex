interface AppRow {
  id: string;
  status: string;
  opportunity: { title: string; org: string | null };
  resumeVersions: Array<{ id: string }>;
}

const statusEl = document.getElementById("status") as HTMLSpanElement;
const selectEl = document.getElementById("application") as HTMLSelectElement;
const fillBtn = document.getElementById("fill") as HTMLButtonElement;
const resultEl = document.getElementById("result") as HTMLParagraphElement;
const pdfLink = document.getElementById("pdf") as HTMLAnchorElement;
const baseEl = document.getElementById("apex-base") as HTMLInputElement;
const passcodeEl = document.getElementById("apex-passcode") as HTMLInputElement;
const saveConfigBtn = document.getElementById("save-config") as HTMLButtonElement;

const versionByApp = new Map<string, string>();
let configuredBase = "http://localhost:3000";

function api(path: string, method?: string, body?: unknown) {
  return chrome.runtime.sendMessage({ type: "api", path, method, body });
}

async function loadApplications() {
  const response = await api("/api/applications");
  if (!response?.ok) {
    statusEl.classList.remove("up");
    resultEl.textContent = response?.data?.error ?? "APEX server unreachable";
    resultEl.className = "result err";
    return;
  }
  statusEl.classList.add("up");
  const apps = response.data as AppRow[];
  for (const app of apps) {
    const option = document.createElement("option");
    option.value = app.id;
    option.textContent = `${app.opportunity.title}${app.opportunity.org ? ` · ${app.opportunity.org}` : ""} (${app.status.toLowerCase()})`;
    selectEl.appendChild(option);
    if (app.resumeVersions[0]) versionByApp.set(app.id, app.resumeVersions[0].id);
  }
  // preselect the most recently updated non-terminal application
  const active = apps.find((a) => !["REJECTED", "WITHDRAWN", "ACCEPTED"].includes(a.status));
  if (active) selectEl.value = active.id;
  updatePdfLink();
}

function updatePdfLink() {
  const versionId = versionByApp.get(selectEl.value);
  if (versionId) {
    pdfLink.href = `${configuredBase}/api/resume-versions/${versionId}/pdf`;
    pdfLink.hidden = false;
  } else {
    pdfLink.hidden = true;
  }
}

selectEl.addEventListener("change", updatePdfLink);

saveConfigBtn.addEventListener("click", async () => {
  const apexBase = baseEl.value.trim().replace(/\/$/, "") || "http://localhost:3000";
  await chrome.storage.sync.set({ apexBase, apexPasscode: passcodeEl.value });
  window.location.reload();
});

fillBtn.addEventListener("click", async () => {
  fillBtn.disabled = true;
  resultEl.className = "result";
  resultEl.textContent = "Reading page + mapping fields…";
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) throw new Error("No active tab");
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["content.js"] });
    const outcome = await chrome.tabs.sendMessage(tab.id, {
      type: "apex-fill",
      applicationId: selectEl.value || undefined,
    });
    if (outcome?.ok) {
      resultEl.textContent = `Filled ${outcome.filled}/${outcome.total} fields — review, then submit yourself.`;
      resultEl.className = "result ok";
    } else {
      resultEl.textContent = outcome?.error ?? "Fill failed";
      resultEl.className = "result err";
    }
  } catch (error) {
    resultEl.textContent = error instanceof Error ? error.message : "Fill failed";
    resultEl.className = "result err";
  } finally {
    fillBtn.disabled = false;
  }
});

async function init() {
  const stored = await chrome.storage.sync.get(["apexBase", "apexPasscode"]);
  configuredBase =
    (stored.apexBase as string | undefined)?.replace(/\/$/, "") ?? "http://localhost:3000";
  baseEl.value = configuredBase;
  passcodeEl.value = (stored.apexPasscode as string | undefined) ?? "";
  await loadApplications();
}

void init();
