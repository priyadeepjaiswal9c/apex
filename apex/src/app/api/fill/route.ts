import { z } from "zod";
import { prisma } from "@/lib/db";
import { LlmNotConfiguredError } from "@/lib/llm/client";
import { structuredCompletion } from "@/lib/llm/structured";
import { getOrSeedProfile, profileData } from "@/lib/profile";

/**
 * Assisted-apply field mapping (P2). The extension's content script extracts
 * form fields; this endpoint maps them to truthful values from the profile
 * (+ the tailored context when an applicationId is given). The extension
 * fills — the human always submits.
 */

const FieldSchema = z.object({
  key: z.string(),
  label: z.string().optional(),
  name: z.string().optional(),
  placeholder: z.string().optional(),
  type: z.string().optional(),
  options: z.array(z.string()).optional(),
  maxLength: z.number().optional(),
});

const RequestSchema = z.object({
  fields: z.array(FieldSchema).min(1).max(80),
  applicationId: z.string().optional(),
  url: z.string().optional(),
  pageTitle: z.string().optional(),
});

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

const FILL_SYSTEM = `You map web-form fields to values from a candidate's profile for a job/internship/hackathon application.

Rules:
- Only use facts present in the profile/context. If the answer isn't derivable (e.g. T-shirt size, dietary preference), return "" for that field — NEVER guess or invent.
- Free-text answers ("why do you want to join", "about you", "describe a project"): write them in first person, specific and grounded in the profile's real projects/experience, 2-4 sentences unless maxLength forces shorter. No buzzword filler.
- Respect maxLength. For select/radio fields, the value MUST be exactly one of the given options (or "" if none applies truthfully).
- Names: split sensibly for first/last name fields. URLs: use the profile's real links.
- Return a value entry for EVERY field key you were given.`;

export async function POST(request: Request) {
  const parsed = RequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Invalid request" }, { status: 400 });
  }
  const { fields, applicationId, url, pageTitle } = parsed.data;

  try {
    const profile = await getOrSeedProfile();
    const data = profileData(profile);

    let opportunityContext = "";
    if (applicationId) {
      const app = await prisma.application.findUnique({
        where: { id: applicationId },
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
      `<page title=${JSON.stringify(pageTitle ?? "")} url=${JSON.stringify(url ?? "")} />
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

    // audit trail — the P4 learning loop reads these
    await prisma.event.create({
      data: {
        applicationId: applicationId ?? null,
        type: "autofill",
        payload: {
          url: url ?? null,
          pageTitle: pageTitle ?? null,
          fieldCount: fields.length,
          filledCount: result.values.filter((v) => v.value !== "").length,
        },
      },
    });

    return Response.json(result);
  } catch (error) {
    if (error instanceof LlmNotConfiguredError) {
      return Response.json({ error: error.message }, { status: 503 });
    }
    console.error("fill failed", error);
    return Response.json(
      { error: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 },
    );
  }
}
