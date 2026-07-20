import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const PDFLATEX_CANDIDATES = [
  process.env.PDFLATEX_PATH,
  path.join(homedir(), "Library/TinyTeX/bin/universal-darwin/pdflatex"),
  "/Library/TeX/texbin/pdflatex",
  "/usr/local/bin/pdflatex",
  "/opt/homebrew/bin/pdflatex",
  "/usr/bin/pdflatex",
].filter((candidate): candidate is string => Boolean(candidate));

let cachedPdflatex: string | null = null;

export function resolvePdflatex(): string {
  if (cachedPdflatex) return cachedPdflatex;
  for (const candidate of PDFLATEX_CANDIDATES) {
    if (existsSync(candidate)) {
      cachedPdflatex = candidate;
      return candidate;
    }
  }
  // fall back to PATH resolution; execFile will fail loudly if absent
  cachedPdflatex = "pdflatex";
  return cachedPdflatex;
}

export class LatexCompileError extends Error {
  constructor(
    message: string,
    public readonly log: string,
  ) {
    super(message);
    this.name = "LatexCompileError";
  }
}

/** Parse pdflatex's authoritative page-count line. Missing output fails closed. */
export function parsePdflatexPageCount(stdout: string): number {
  const pageMatch = stdout.match(/Output written on .*\((\d+) pages?[,)]/);
  if (!pageMatch) {
    throw new LatexCompileError("pdflatex output did not report a PDF page count", stdout);
  }
  return Number(pageMatch[1]);
}

/** Compile a .tex source to PDF. Returns the PDF bytes + page count. */
export async function compileLatex(
  texSource: string,
): Promise<{ pdf: Buffer; pages: number }> {
  const workDir = await mkdtemp(path.join(tmpdir(), "apex-tex-"));
  try {
    const texPath = path.join(workDir, "resume.tex");
    await writeFile(texPath, texSource, "utf-8");
    const pdflatex = resolvePdflatex();
    let stdout = "";
    try {
      ({ stdout } = await execFileAsync(
        pdflatex,
        [
          "-no-shell-escape",
          "-interaction=nonstopmode",
          "-halt-on-error",
          "-output-directory",
          workDir,
          texPath,
        ],
        { timeout: 120_000, cwd: workDir },
      ));
    } catch (error) {
      const log = await readFile(path.join(workDir, "resume.log"), "utf-8").catch(() => "");
      const tail = log.split("\n").slice(-60).join("\n");
      throw new LatexCompileError(
        `pdflatex failed: ${error instanceof Error ? error.message : String(error)}`,
        tail,
      );
    }
    const pdf = await readFile(path.join(workDir, "resume.pdf"));
    const pages = parsePdflatexPageCount(stdout);
    return { pdf, pages };
  } finally {
    await rm(workDir, { recursive: true, force: true });
  }
}
