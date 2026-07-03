import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import {
  EXTRACT_MODEL,
  TAILOR_MODEL,
  getAnthropic,
  isAnthropicConfigured,
  isLlmConfigured,
  LlmNotConfiguredError,
} from "../llm/client";
import {
  GEMINI_EXTRACT_MODEL,
  GEMINI_TAILOR_MODEL,
  geminiStructured,
} from "../llm/gemini";
import type { ResumeData } from "../resume";
import {
  ExtractedOpportunitySchema,
  TailorPatchSchema,
  type ExtractedOpportunity,
  type TailorPatch,
} from "./schema";

export { ExtractedOpportunitySchema, TailorPatchSchema };
export type { ExtractedOpportunity, TailorPatch };
export { isLlmConfigured, LlmNotConfiguredError } from "../llm/client";

const EXTRACT_SYSTEM =
  "You extract structured facts from job/internship/hackathon postings. Be faithful to the text; never invent details.";

/** Stage 1 (cheap model): raw posting text → structured opportunity. */
export async function extractOpportunity(postingText: string): Promise<ExtractedOpportunity> {
  if (!isLlmConfigured()) throw new LlmNotConfiguredError();
  const userText = `Extract the opportunity details from this posting:\n\n<posting>\n${postingText}\n</posting>`;

  if (!isAnthropicConfigured()) {
    return geminiStructured(
      GEMINI_EXTRACT_MODEL,
      EXTRACT_SYSTEM,
      userText,
      ExtractedOpportunitySchema,
    );
  }

  const client = getAnthropic();
  const response = await client.messages.parse({
    model: EXTRACT_MODEL,
    max_tokens: 2048,
    system: EXTRACT_SYSTEM,
    messages: [{ role: "user", content: userText }],
    output_config: { format: zodOutputFormat(ExtractedOpportunitySchema) },
  });
  if (!response.parsed_output) throw new Error("Extraction returned no parseable output");
  return response.parsed_output;
}

const TAILOR_SYSTEM = `You are APEX's résumé-tailoring engine. You rewrite the CONTENT of a candidate's résumé to fit one specific posting, as a patch keyed by entry ids.

Hard rules — violating any of these makes the output unusable:
- NEVER invent facts, numbers, tools, or experience. Every claim must be supported by the original résumé. You may reword, reorder, emphasize, merge, or drop — never fabricate.
- NEVER change what a claim concludes or implies. If a bullet says the study "advised against adoption", the rewrite must keep that outcome. Emphasis may change; meaning may not.
- No adjective inflation: don't add words like "robust", "advanced", "cutting-edge" unless the original bullet had them. Proofread — no typos.
- LENGTH IS CRITICAL: every bullet must be ≤ 110 characters BEFORE the ** markers are counted (the originals average ~105). Longer bullets wrap to two lines and push the résumé past one page, which is an automatic rejection. Never return more bullets for an entry than the original had.
- Keep the rich-text convention: **bold** for emphasis of key facts/metrics, ~ for "approximately", – for ranges. Bold the terms most relevant to THIS posting.
- Keep bullets in strong action-verb form ("Shipped...", "Built...", "Led...").
- Skills: only reorder or drop keywords within existing groups; never add new skills.
- Projects: reorder so the most relevant project is first; drop a project only if clearly irrelevant AND space is needed.

Optimize for: (1) relevance to the posting's requirements, (2) ATS keyword match using the posting's own vocabulary where truthful, (3) recruiter skimmability.`;

/** Stage 2 (strong model): profile + opportunity → tailor patch. */
export async function generateTailorPatch(
  profile: ResumeData,
  opportunity: { title: string; org?: string | null; summary?: string | null; description: string },
  feedback?: string,
): Promise<TailorPatch> {
  if (!isLlmConfigured()) throw new LlmNotConfiguredError();

  const resumeForModel = {
    work: profile.work.map(({ id, name, position, highlights }) => ({ id, name, position, highlights })),
    projects: profile.projects.map(({ id, name, tagline, keywords, highlights }) => ({
      id, name, tagline, keywords, highlights,
    })),
    skills: profile.skills,
    awards: profile.awards.map(({ id, title, summary }) => ({ id, title, summary })),
  };

  const userText = `<posting title=${JSON.stringify(opportunity.title)} org=${JSON.stringify(opportunity.org ?? "")}>
${opportunity.summary ? opportunity.summary + "\n\n" : ""}${opportunity.description}
</posting>

<resume>
${JSON.stringify(resumeForModel, null, 2)}
</resume>

Produce the tailor patch for this posting.${feedback ? `\n\nIMPORTANT FEEDBACK on your previous attempt — fix this:\n${feedback}` : ""}`;

  if (!isAnthropicConfigured()) {
    return geminiStructured(GEMINI_TAILOR_MODEL, TAILOR_SYSTEM, userText, TailorPatchSchema);
  }

  const client = getAnthropic();
  const response = await client.messages.parse({
    model: TAILOR_MODEL,
    max_tokens: 16000,
    thinking: { type: "adaptive" },
    system: TAILOR_SYSTEM,
    messages: [{ role: "user", content: userText }],
    output_config: { format: zodOutputFormat(TailorPatchSchema) },
  });
  if (!response.parsed_output) throw new Error("Tailoring returned no parseable output");
  return response.parsed_output;
}

/** Deterministically apply a patch to the canonical profile → tailored ResumeData. */
export function applyTailorPatch(profile: ResumeData, patch: TailorPatch): ResumeData {
  const tailored: ResumeData = structuredClone(profile);

  for (const workPatch of patch.work) {
    const entry = tailored.work.find((w) => w.id === workPatch.id);
    if (entry && workPatch.highlights.length > 0) entry.highlights = workPatch.highlights;
  }

  const projectsById = new Map(tailored.projects.map((p) => [p.id, p]));
  const orderedProjects = [];
  for (const projectPatch of patch.projects) {
    const project = projectsById.get(projectPatch.id);
    if (!project || !projectPatch.include) continue;
    if (projectPatch.highlights.length > 0) project.highlights = projectPatch.highlights;
    orderedProjects.push(project);
    projectsById.delete(projectPatch.id);
  }
  // anything the model forgot to mention stays, in original order, at the end
  orderedProjects.push(...projectsById.values());
  tailored.projects = orderedProjects.length > 0 ? orderedProjects : tailored.projects;

  for (const skillPatch of patch.skills) {
    const group = tailored.skills.find((g) => g.name === skillPatch.name);
    if (!group || skillPatch.keywords.length === 0) continue;
    // guard: only accept keywords that exist in the canonical group (no invented skills)
    const canonical = new Set(group.keywords);
    const filtered = skillPatch.keywords.filter((k) => canonical.has(k));
    if (filtered.length > 0) group.keywords = filtered;
  }

  if (patch.awardIdsInOrder.length > 0) {
    const awardsById = new Map(tailored.awards.map((a) => [a.id, a]));
    const orderedAwards = patch.awardIdsInOrder
      .map((id) => awardsById.get(id))
      .filter((a): a is NonNullable<typeof a> => Boolean(a));
    if (orderedAwards.length > 0) tailored.awards = orderedAwards;
  }

  tailored.meta = { ...tailored.meta, canonical: false };
  return tailored;
}
