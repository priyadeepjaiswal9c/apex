import { compileLatex } from "./compile";
import { renderLatex } from "./template";
import { ResumeDataSchema, type ResumeData } from "./types";

export * from "./types";
export * from "./latex";
export { renderLatex } from "./template";
export { compileLatex, LatexCompileError, resolvePdflatex } from "./compile";

/** Validate unknown input into ResumeData (throws ZodError). */
export function parseResumeData(input: unknown): ResumeData {
  return ResumeDataSchema.parse(input);
}

/** data → .tex → PDF bytes. The P0 spine end-to-end. */
export async function renderResumePdf(
  data: ResumeData,
): Promise<{ pdf: Buffer; tex: string; pages: number }> {
  const tex = renderLatex(data);
  const { pdf, pages } = await compileLatex(tex);
  return { pdf, tex, pages };
}
