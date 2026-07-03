import { z } from "zod";

/**
 * Structured-output schemas for the LLM stages.
 *
 * The tailor stage returns a PATCH keyed by entry ids — never a full résumé —
 * so contact info, education, dates, and links can't be corrupted by the model.
 * Kept free of z.record / defaults so zodOutputFormat maps cleanly to the
 * API's supported JSON-schema subset.
 */

export const ExtractedOpportunitySchema = z.object({
  title: z.string().describe("Role / event title, e.g. 'SDE Intern' or 'ETHIndia 2026'"),
  org: z.string().nullable().describe("Company or organizer; null if not stated"),
  domain: z
    .enum(["HACKATHON", "INTERNSHIP", "JOB"])
    .describe("Opportunity type"),
  location: z.string().nullable(),
  deadline: z
    .string()
    .nullable()
    .describe("Application deadline as ISO date (YYYY-MM-DD) if stated, else null"),
  tags: z.array(z.string()).describe("5-12 skill/tech/theme keywords from the posting"),
  summary: z.string().describe("2-3 sentence summary of what they're looking for"),
});
export type ExtractedOpportunity = z.infer<typeof ExtractedOpportunitySchema>;

const WorkPatchSchema = z.object({
  id: z.string().describe("id of the work entry being patched"),
  highlights: z
    .array(z.string())
    .describe(
      "Full replacement bullet list, reworded/reordered for this posting. Keep the **bold** marker convention and every fact truthful to the original.",
    ),
});

const ProjectPatchSchema = z.object({
  id: z.string().describe("id of the project being patched"),
  include: z.boolean().describe("false to drop this project from the tailored résumé"),
  highlights: z
    .array(z.string())
    .describe("Full replacement bullet list (ignored when include=false)"),
});

const SkillGroupPatchSchema = z.object({
  name: z.string().describe("Skill group name, must match an existing group"),
  keywords: z
    .array(z.string())
    .describe("Reordered keywords, most relevant first. Only reorder/drop — never invent skills."),
});

export const TailorPatchSchema = z.object({
  rationale: z
    .string()
    .describe("3-6 sentences for the user: what you emphasized and why, tied to the posting"),
  work: z.array(WorkPatchSchema),
  projects: z
    .array(ProjectPatchSchema)
    .describe("One entry per project, in the display order for the tailored résumé"),
  skills: z.array(SkillGroupPatchSchema),
  awardIdsInOrder: z
    .array(z.string())
    .describe("Award ids to keep, in display order (usually all of them)"),
});
export type TailorPatch = z.infer<typeof TailorPatchSchema>;
