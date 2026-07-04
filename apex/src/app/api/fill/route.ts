import { z } from "zod";
import { prisma } from "@/lib/db";
import { FieldSchema, mapFields } from "@/lib/fill/map";
import { LlmNotConfiguredError } from "@/lib/llm/client";

/**
 * Assisted-apply field mapping (P2). The extension's content script extracts
 * form fields; this endpoint maps them (via the shared fill core, also used by
 * the P4 auto runner) to truthful values from the profile. The extension
 * fills — the human always submits.
 */

const RequestSchema = z.object({
  fields: z.array(FieldSchema).min(1).max(80),
  applicationId: z.string().optional(),
  url: z.string().optional(),
  pageTitle: z.string().optional(),
});

export async function POST(request: Request) {
  const parsed = RequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Invalid request" }, { status: 400 });
  }
  const { fields, applicationId, url, pageTitle } = parsed.data;

  try {
    const values = await mapFields(fields, { applicationId, url, pageTitle });

    // audit trail — the P4 learning loop reads these
    await prisma.event.create({
      data: {
        applicationId: applicationId ?? null,
        type: "autofill",
        payload: {
          url: url ?? null,
          pageTitle: pageTitle ?? null,
          fieldCount: fields.length,
          filledCount: values.filter((v) => v.value !== "").length,
        },
      },
    });

    return Response.json({ values });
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
