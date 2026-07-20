/**
 * P4 auto mode (sandboxed). Drives an isolated browser to fill an application
 * form on an ALLOWLISTED sandbox target — dry-run by default (fills, never
 * submits). Every action is written to the Event log (type "auto_apply_step").
 *
 *   npm run auto -- --url <url> [--application <id>] [--submit] [--headed]
 *                  [--i-know-not-sandbox]
 *
 * Defaults to the bundled local mock form served by the dev server.
 * `--submit` is honoured only on allowlisted sandbox targets; real targets are
 * refused by the allowlist and stay in the Human Review queue.
 */
import "dotenv/config";
import { runAutoApply } from "@/lib/auto/runner";

function flag(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i !== -1 ? process.argv[i + 1] : undefined;
}
function bool(name: string): boolean {
  return process.argv.includes(`--${name}`);
}

async function main() {
  const url = flag("url") ?? "http://localhost:3000/mock/hackathon-form.html";
  const applicationId = flag("application");
  const submit = bool("submit");
  const headed = bool("headed");
  const acknowledgeNonSandboxSubmit = bool("i-know-not-sandbox");

  console.log(`\n▶ APEX auto mode ${submit ? "(SUBMIT)" : "(dry-run — will not submit)"}`);
  console.log(`  target: ${url}`);
  if (applicationId) console.log(`  application: ${applicationId}`);

  const report = await runAutoApply({
    url,
    applicationId,
    submit,
    headed,
    acknowledgeNonSandboxSubmit,
  });

  console.log(`\n─ audit trail ─────────────────────────────`);
  for (const s of report.steps) {
    console.log(`  ${s.ok ? "✓" : "✗"} ${s.step}${s.detail ? ` — ${s.detail}` : ""}`);
  }
  console.log(`───────────────────────────────────────────`);
  console.log(
    `  allowed=${report.allowed} found=${report.fieldsFound} filled=${report.fieldsFilled} submitted=${report.submitted} dryRun=${report.dryRun}`,
  );
  if (report.screenshot) console.log(`  screenshot: ${report.screenshot}`);
  if (report.error) console.log(`  error: ${report.error}`);

  process.exit(report.error && !report.allowed ? 2 : report.error ? 1 : 0);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.stack ?? err.message : err);
  process.exit(1);
});
