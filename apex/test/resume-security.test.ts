import assert from "node:assert/strict";
import test from "node:test";
import { LatexCompileError, parsePdflatexPageCount } from "../src/lib/resume/compile";
import { escapeUrl } from "../src/lib/resume/latex";
import { SafeUrlSchema } from "../src/lib/resume/types";

test("malicious URL characters are rejected and neutralized for LaTeX", () => {
  const malicious = String.raw`https://x/}\input{/etc/passwd}%`;
  assert.equal(SafeUrlSchema.safeParse(malicious).success, false);

  const escaped = escapeUrl(malicious);
  assert.equal(escaped.includes(String.raw`\input`), false);
  assert.match(escaped, /\\textbackslash\{\}input/);
  assert.match(escaped, /\\\}/);
  assert.match(escaped, /\\\{/);
});

test("pdflatex page count parses the compiler summary", () => {
  assert.equal(
    parsePdflatexPageCount("Output written on /tmp/resume.pdf (1 page, 12345 bytes)."),
    1,
  );
});

test("missing pdflatex page-count output fails closed", () => {
  assert.throws(
    () => parsePdflatexPageCount("Transcript written on resume.log."),
    LatexCompileError,
  );
});
