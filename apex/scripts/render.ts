/**
 * P0 acceptance check: seed profile → LaTeX → compiled PDF.
 *
 *   npm run render [-- <input.json>] [--out <dir>]
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseResumeData, renderResumePdf } from "../src/lib/resume";

async function main() {
  const args = process.argv.slice(2);
  const outFlag = args.indexOf("--out");
  const outDir = outFlag !== -1 ? args[outFlag + 1] : "out";
  const input =
    args.find((a, i) => !a.startsWith("--") && (outFlag === -1 || i !== outFlag + 1)) ??
    path.join("src", "data", "profile.seed.json");

  const raw = JSON.parse(await readFile(input, "utf-8"));
  const data = parseResumeData(raw);

  console.log(`Rendering résumé for ${data.basics.name} from ${input} ...`);
  const started = Date.now();
  const { pdf, tex } = await renderResumePdf(data);

  await mkdir(outDir, { recursive: true });
  const base = data.basics.name.replace(/\s+/g, "_");
  const pdfPath = path.join(outDir, `${base}_Resume.pdf`);
  const texPath = path.join(outDir, `${base}_Resume.tex`);
  await writeFile(pdfPath, pdf);
  await writeFile(texPath, tex, "utf-8");

  console.log(`✓ ${pdfPath} (${(pdf.length / 1024).toFixed(1)} KiB in ${Date.now() - started}ms)`);
  console.log(`✓ ${texPath}`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  if (err && typeof err === "object" && "log" in err) {
    console.error("--- LaTeX log tail ---\n" + (err as { log: string }).log);
  }
  process.exit(1);
});
