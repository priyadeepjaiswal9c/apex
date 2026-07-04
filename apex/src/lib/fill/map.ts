import { z } from "zod";
import { prisma } from "@/lib/db";
import { structuredCompletion } from "@/lib/llm/structured";
import { getOrSeedProfile, profileData } from "@/lib/profile";

/**
 * Shared field-mapping core (P2 assisted + P4 auto). Given form fields, maps
 * each to a truthful value from the profile (+ tailored context when an
 * applicationId is given). No-guessing: unknown fields come back "".
 *
 * Both callers own their own Event audit entry — the extension logs "autofill",
 * the auto runner logs "auto_apply_step" — so this stays a pure mapping fn.
 */

export const FieldSchema = z.object({
  key: z.string(),
  label: z.string().optional(),
  name: z.string().optional(),
  placeholder: z.string().optional(),
  type: z.string().optional(),
  options: z.array(z.string()).optional(),
  maxLength: z.number().optional(),
});
export type FormField = z.infer<typeof FieldSchema>;

const FillResponseSchema = z.object({
  values: z.array(
    z.object({
      key: z.string().describe("key of the field being filled"),
      value: z
        .string()
        .describe("the value to type/select; empty string if unknown or not applicable"),
    }),
  ),
});

export type FieldValue = { key: string; value: string };

const FILL_SYSTEM = `You map web-form fields to values from a candidate's profile for a job/internship/hackathon application.

Rules:
- Only use facts present in the profile/context. If the answer isn't derivable (e.g. T-shirt size, dietary preference), return "" for that field — NEVER guess or invent.
- Free-text answers ("why do you want to join", "about you", "describe a project"): write them in first person, specific and grounded in the profile's real projects/experience, 2-4 sentences unless maxLength forces shorter. No buzzword filler.
- Respect maxLength. For select/radio fields, the value MUST be exactly one of the given options (or "" if none applies truthfully).
- Names: split sensibly for first/last name fields. URLs: use the profile's real links.
- Return a value entry for EVERY field key you were given.`;

export async function mapFields(
  fields: FormField[],
  ctx: { applicationId?: string; url?: string; pageTitle?: string } = {},
): Promise<FieldValue[]> {
  const profile = await getOrSeedProfile();
  const data = profileData(profile);

  let opportunityContext = "";
  if (ctx.applicationId) {
    const app = await prisma.application.findUnique({
      where: { id: ctx.applicationId },
      include: {
        opportunity: true,
        resumeVersions: {
          select: { rationale: true },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
    });
    if (app) {
      opportunityContext = `\n<target-opportunity title=${JSON.stringify(app.opportunity.title)} org=${JSON.stringify(app.opportunity.org ?? "")} domain="${app.opportunity.domain}">
${app.opportunity.description.slice(0, 4000)}
</target-opportunity>
${app.resumeVersions[0]?.rationale ? `<tailoring-notes>${app.resumeVersions[0].rationale}</tailoring-notes>` : ""}`;
    }
  }

  const result = await structuredCompletion(
    "cheap",
    FILL_SYSTEM,
    `<page title=${JSON.stringify(ctx.pageTitle ?? "")} url=${JSON.stringify(ctx.url ?? "")} />
${opportunityContext}
<profile>
${JSON.stringify(data, null, 2)}
</profile>

<form-fields>
${JSON.stringify(fields, null, 2)}
</form-fields>

Map every field to its value.`,
    FillResponseSchema,
  );

  return result.values;
}
