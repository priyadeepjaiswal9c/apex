/**
 * Content script: extracts fillable form fields, asks the APEX server
 * (via the background worker) for values, applies them, and highlights
 * what was filled. It NEVER clicks submit — the human reviews and submits.
 */

interface FieldInfo {
  key: string;
  label?: string;
  name?: string;
  placeholder?: string;
  type?: string;
  options?: string[];
  maxLength?: number;
}

type Fillable = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

const apexWindow = window as Window & { __apexContentLoaded?: boolean };

const FILLABLE_INPUT_TYPES = new Set([
  "text", "email", "tel", "url", "number", "search", "date", "",
]);

function isVisible(el: HTMLElement): boolean {
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0 && getComputedStyle(el).visibility !== "hidden";
}

function labelFor(el: Fillable): string | undefined {
  if (el.id) {
    const label = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
    if (label?.textContent?.trim()) return label.textContent.trim();
  }
  const wrapping = el.closest("label");
  if (wrapping?.textContent?.trim()) return wrapping.textContent.trim();
  const aria = el.getAttribute("aria-label");
  if (aria) return aria;
  const labelledBy = el.getAttribute("aria-labelledby");
  if (labelledBy) {
    const text = labelledBy
      .split(/\s+/)
      .map((id) => document.getElementById(id)?.textContent?.trim() ?? "")
      .join(" ")
      .trim();
    if (text) return text;
  }
  return undefined;
}

interface Collected {
  fields: FieldInfo[];
  elements: Map<string, Fillable | Fillable[]>;
}

function collectFields(): Collected {
  const fields: FieldInfo[] = [];
  const elements = new Map<string, Fillable | Fillable[]>();
  const seenRadioGroups = new Set<string>();
  let counter = 0;

  const candidates = document.querySelectorAll<Fillable>("input, textarea, select");
  for (const el of candidates) {
    if (el.disabled || !isVisible(el)) continue;
    if ("readOnly" in el && el.readOnly) continue;

    if (el instanceof HTMLInputElement && el.type === "radio") {
      const group = el.name;
      if (!group || seenRadioGroups.has(group)) continue;
      seenRadioGroups.add(group);
      const radios = [
        ...document.querySelectorAll<HTMLInputElement>(
          `input[type="radio"][name="${CSS.escape(group)}"]`,
        ),
      ];
      const options = radios.map((r) => labelFor(r) ?? r.value).filter(Boolean);
      const key = `f${counter++}`;
      fields.push({ key, label: labelFor(el), name: group, type: "radio", options });
      elements.set(key, radios);
      continue;
    }

    if (el instanceof HTMLInputElement && !FILLABLE_INPUT_TYPES.has(el.type)) continue;
    if (el instanceof HTMLSelectElement) {
      const options = [...el.options].map((o) => o.textContent?.trim() ?? "").filter(Boolean);
      const key = `f${counter++}`;
      fields.push({ key, label: labelFor(el), name: el.name || undefined, type: "select", options });
      elements.set(key, el);
      continue;
    }

    const key = `f${counter++}`;
    fields.push({
      key,
      label: labelFor(el),
      name: el.name || undefined,
      placeholder: (el as HTMLInputElement).placeholder || undefined,
      type: el instanceof HTMLTextAreaElement ? "textarea" : (el as HTMLInputElement).type,
      maxLength:
        "maxLength" in el && el.maxLength > 0 && el.maxLength < 100000
          ? el.maxLength
          : undefined,
    });
    elements.set(key, el);
  }
  return { fields, elements };
}

/** React-safe value setter: use the native prototype setter, then fire events. */
function setNativeValue(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto =
    el instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
  setter ? setter.call(el, value) : ((el as HTMLInputElement).value = value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
}

function highlight(el: HTMLElement) {
  el.style.outline = "2px solid #e8b64c";
  el.style.outlineOffset = "1px";
  setTimeout(() => {
    el.style.outline = "";
    el.style.outlineOffset = "";
  }, 6000);
}

function applyValue(target: Fillable | Fillable[], value: string): boolean {
  if (!value) return false;
  if (Array.isArray(target)) {
    // radio group — click the option whose label/value matches
    const match = target.find(
      (r) => (labelFor(r) ?? r.value).trim().toLowerCase() === value.trim().toLowerCase(),
    );
    if (!match) return false;
    match.click();
    highlight(match.closest("label") ?? match);
    return true;
  }
  if (target instanceof HTMLSelectElement) {
    const option = [...target.options].find(
      (o) => (o.textContent?.trim() ?? "").toLowerCase() === value.trim().toLowerCase(),
    );
    if (!option) return false;
    target.value = option.value;
    target.dispatchEvent(new Event("change", { bubbles: true }));
    highlight(target);
    return true;
  }
  setNativeValue(target, value);
  highlight(target);
  return true;
}

async function fillPage(applicationId?: string) {
  const { fields, elements } = collectFields();
  if (fields.length === 0) {
    return { ok: false, error: "No fillable form fields found on this page." };
  }
  const response = await chrome.runtime.sendMessage({
    type: "api",
    path: "/api/fill",
    method: "POST",
    body: {
      fields,
      applicationId: applicationId || undefined,
      url: location.href,
      pageTitle: document.title,
    },
  });
  if (!response?.ok) {
    return { ok: false, error: response?.data?.error ?? "Fill request failed" };
  }
  let filled = 0;
  for (const { key, value } of response.data.values as Array<{ key: string; value: string }>) {
    const target = elements.get(key);
    if (target && applyValue(target, value)) filled++;
  }
  return { ok: true, filled, total: fields.length };
}

if (!apexWindow.__apexContentLoaded) {
  apexWindow.__apexContentLoaded = true;
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type !== "apex-fill") return;
    fillPage(message.applicationId).then(sendResponse);
    return true;
  });
}
