import { mkdir } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";
import { prisma } from "@/lib/db";
import {
  checkAllowed,
  checkNavigationAllowed,
  isCuratedTarget,
} from "@/lib/auto/allowlist";
import { mapFields, type FormField } from "@/lib/fill/map";

/**
 * P4 auto mode — sandboxed. Drives an ISOLATED (fresh, cookie-less) browser
 * context to fill an application form on an allowlisted sandbox target, using
 * the exact same truthful field-mapping as assisted mode. Every action is
 * appended to the Event log as type "auto_apply_step" — a full audit trail.
 *
 * Safety invariants:
 *  - target must pass the allowlist (checkAllowed) or nothing launches;
 *  - dry-run is the DEFAULT — the form is filled but never submitted;
 *  - the context is isolated (no persistent profile / no real login cookies) so
 *    auto mode can never act as a real primary account (master-prompt rule).
 */

export interface AutoRunOptions {
  url: string;
  applicationId?: string;
  /** false (default) = fill but do NOT submit. true = also click submit (sandbox only). */
  submit?: boolean;
  /** Required in addition to submit for operator-added (non-curated) hosts. */
  acknowledgeNonSandboxSubmit?: boolean;
  /** show the browser window instead of headless (debugging). */
  headed?: boolean;
  /** ms between field fills — human-grade pacing / rate limit. */
  fillDelayMs?: number;
}

export interface AutoStep {
  step: string;
  detail?: string;
  ok: boolean;
}

export interface AutoRunReport {
  url: string;
  allowed: boolean;
  applicationId?: string;
  dryRun: boolean;
  fieldsFound: number;
  fieldsFilled: number;
  submitted: boolean;
  screenshot?: string;
  steps: AutoStep[];
  error?: string;
}

/** In-page collector — mirrors the extension content script, but tags each
 *  element with data-apex-key so the runner can drive it by selector. */
interface CollectedField extends FormField {
  selector: string;
  radioOptions?: { value: string; selector: string }[];
}

const PAGE_COLLECT = `() => {
  const FILLABLE = new Set(["text","email","tel","url","number","search","date",""]);
  const isVisible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden"; };
  const labelFor = (el) => {
    if (el.id) { const l = document.querySelector('label[for="' + CSS.escape(el.id) + '"]'); if (l?.textContent?.trim()) return l.textContent.trim(); }
    const w = el.closest("label"); if (w?.textContent?.trim()) return w.textContent.trim();
    const a = el.getAttribute("aria-label"); if (a) return a;
    return undefined;
  };
  const out = []; const seen = new Set(); let n = 0;
  for (const el of document.querySelectorAll("input, textarea, select")) {
    if (el.disabled || !isVisible(el)) continue;
    if ("readOnly" in el && el.readOnly) continue;
    if (el instanceof HTMLInputElement && el.type === "radio") {
      const g = el.name; if (!g || seen.has(g)) continue; seen.add(g);
      const radios = [...document.querySelectorAll('input[type="radio"][name="' + CSS.escape(g) + '"]')];
      const key = "f" + n++;
      const radioOptions = radios.map((r, i) => { const sel = key + "__" + i; r.setAttribute("data-apex-key", sel); return { value: labelFor(r) ?? r.value, selector: '[data-apex-key="' + sel + '"]' }; });
      out.push({ key, label: labelFor(el), name: g, type: "radio", options: radioOptions.map((o) => o.value), selector: radioOptions[0]?.selector, radioOptions });
      continue;
    }
    if (el instanceof HTMLInputElement && !FILLABLE.has(el.type)) continue;
    const key = "f" + n++; el.setAttribute("data-apex-key", key); const selector = '[data-apex-key="' + key + '"]';
    if (el instanceof HTMLSelectElement) {
      out.push({ key, label: labelFor(el), name: el.name || undefined, type: "select", options: [...el.options].map((o) => o.textContent?.trim() ?? "").filter(Boolean), selector });
      continue;
    }
    out.push({ key, label: labelFor(el), name: el.name || undefined, placeholder: el.placeholder || undefined, type: el instanceof HTMLTextAreaElement ? "textarea" : el.type, maxLength: ("maxLength" in el && el.maxLength > 0 && el.maxLength < 1e5) ? el.maxLength : undefined, selector });
  }
  return out;
}`;

export async function runAutoApply(opts: AutoRunOptions): Promise<AutoRunReport> {
  const dryRun = opts.submit !== true;
  const steps: AutoStep[] = [];
  const report: AutoRunReport = {
    url: opts.url,
    allowed: false,
    applicationId: opts.applicationId,
    dryRun,
    fieldsFound: 0,
    fieldsFilled: 0,
    submitted: false,
    steps,
  };

  const log = async (step: string, ok: boolean, detail?: string, extra?: object) => {
    steps.push({ step, ok, detail });
    await prisma.event.create({
      data: {
        applicationId: opts.applicationId ?? null,
        type: "auto_apply_step",
        payload: { step, ok, detail: detail ?? null, url: opts.url, dryRun, ...extra },
      },
    });
  };

  // Gate 1: allowlist — refuse before launching anything.
  const gate = checkAllowed(opts.url);
  report.allowed = gate.ok;
  await log("allowlist_check", gate.ok, gate.reason);
  if (!gate.ok) {
    report.error = gate.reason;
    return report;
  }
  if (!dryRun && !isCuratedTarget(opts.url) && !opts.acknowledgeNonSandboxSubmit) {
    const reason =
      "submission to an operator-added host requires --i-know-not-sandbox in addition to --submit";
    report.allowed = false;
    report.error = reason;
    await log("submit_safety_check", false, reason);
    return report;
  }

  const browser = await chromium.launch({ headless: !opts.headed });
  try {
    // Isolated context: fresh storage, no persisted login — cannot act as a real account.
    const context = await browser.newContext();
    const page = await context.newPage();
    let navigationViolation: string | null = null;

    // Gate every main-frame document request so HTTP redirects and later form
    // navigations cannot cross from an allowed host to a real target.
    await page.route("**/*", async (route) => {
      const request = route.request();
      if (request.isNavigationRequest() && request.frame() === page.mainFrame()) {
        const navigationGate = checkNavigationAllowed(request.url());
        if (!navigationGate.ok) {
          navigationViolation = navigationGate.reason;
          await route.abort("blockedbyclient");
          await page.close().catch(() => undefined);
          return;
        }
      }
      await route.continue();
    });
    page.on("framenavigated", (frame) => {
      if (frame !== page.mainFrame()) return;
      const navigationGate = checkNavigationAllowed(frame.url());
      if (!navigationGate.ok) {
        navigationViolation = navigationGate.reason;
        void page.close().catch(() => undefined);
      }
    });

    await page.goto(opts.url, { waitUntil: "domcontentloaded", timeout: 30_000 });
    if (navigationViolation) throw new Error(navigationViolation);
    await log("navigate", true, `loaded ${await page.title()}`);

    const fields = (await page.evaluate(`(${PAGE_COLLECT})()`)) as CollectedField[];
    report.fieldsFound = fields.length;
    await log("collect_fields", fields.length > 0, `${fields.length} fillable fields`);
    if (fields.length === 0) {
      report.error = "no fillable fields";
      return report;
    }

    // Map fields to truthful values (same core as assisted mode) — strip the
    // runner-only selector/radioOptions before handing off.
    const plain: FormField[] = fields.map((f) => ({
      key: f.key,
      label: f.label,
      name: f.name,
      placeholder: f.placeholder,
      type: f.type,
      options: f.options,
      maxLength: f.maxLength,
    }));
    const values = await mapFields(plain, {
      applicationId: opts.applicationId,
      url: opts.url,
      pageTitle: await page.title(),
    });
    const filledCount = values.filter((v) => v.value !== "").length;
    await log("map_fields", true, `${filledCount}/${fields.length} have truthful values`);

    const byKey = new Map(fields.map((f) => [f.key, f]));
    const delay = opts.fillDelayMs ?? 120;
    for (const { key, value } of values) {
      const field = byKey.get(key);
      if (!field || !value) continue;
      try {
        if (field.type === "radio" && field.radioOptions) {
          const match = field.radioOptions.find(
            (o) => o.value.trim().toLowerCase() === value.trim().toLowerCase(),
          );
          if (!match) continue;
          await page.check(match.selector, { timeout: 5000 });
        } else if (field.type === "select") {
          await page.selectOption(field.selector, { label: value }).catch(async () => {
            await page.selectOption(field.selector, value);
          });
        } else {
          const v = field.maxLength ? value.slice(0, field.maxLength) : value;
          await page.fill(field.selector, v, { timeout: 5000 });
        }
        report.fieldsFilled++;
        await new Promise((r) => setTimeout(r, delay));
      } catch (e) {
        await log("fill_field", false, `${field.label ?? field.name ?? key}: ${e instanceof Error ? e.message : "failed"}`);
      }
    }
    await log("fill_form", true, `filled ${report.fieldsFilled}/${fields.length} fields`);

    // Audit screenshot of the filled (unsubmitted) form.
    const shotDir = path.join(process.cwd(), "out", "auto");
    await mkdir(shotDir, { recursive: true });
    const shot = path.join(shotDir, `auto-${opts.applicationId ?? "adhoc"}.png`);
    await page.screenshot({ path: shot, fullPage: true });
    report.screenshot = shot;
    await log("screenshot", true, shot);

    if (dryRun) {
      await log("submit_skipped", true, "dry-run: form filled, NOT submitted (human review required)");
    } else {
      const btn = page.locator('button[type="submit"], input[type="submit"]').first();
      if (await btn.count()) {
        try {
          await btn.click({ timeout: 5000 });
          report.submitted = true;
          await log("submit", true, "clicked submit on sandbox target");
        } catch (error) {
          const detail = `submit click failed: ${error instanceof Error ? error.message : "unknown error"}`;
          report.error = detail;
          await log("submit", false, detail);
        }
      } else {
        await log("submit", false, "no submit button found");
      }
    }

    return report;
  } catch (e) {
    report.error = e instanceof Error ? e.message : "auto run failed";
    if (report.error.startsWith("blocked navigation")) report.allowed = false;
    await log("error", false, report.error);
    return report;
  } finally {
    await browser.close();
  }
}
