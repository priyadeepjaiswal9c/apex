import { z } from "zod";
import { prisma } from "@/lib/db";
import { getOrSeedProfile, profileData } from "@/lib/profile";
import { renderResumePdf, LatexCompileError } from "@/lib/resume";
import {
  applyTailorPatch,
  extractOpportunity,
  generateTailorPatch,
  LlmNotConfiguredError,
} from "@/lib/tailor";

export async function GET() {
  const applications = await prisma.application.findMany({
    orderBy: { updatedAt: "desc" },
    include: {
      opportunity: true,
      resumeVersions: {
        select: { id: true, label: true, rationale: true, createdAt: true },
        orderBy: { createdAt: "desc" },
      },
    },
  });
  return Response.json(applications);
}

const CreateSchema = z.object({
  posting: z.string().min(40, "Paste the full posting text (at least a few lines).").optional(),
  opportunityId: z.string().optional(),
  notes: z.string().optional(),
});

/**
 * Posting-in → tailored-résumé-out. The P1 core loop.
 * P3: also accepts an opportunityId from the discovery radar — the
 * opportunity is already structured, so extraction is skipped.
 */
export async function POST(request: Request) {
  const parsed = CreateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || (!parsed.data.posting && !parsed.data.opportunityId)) {
    return Response.json(
      {
        error: parsed.success
          ? "Provide a posting or an opportunityId"
          : (parsed.error.issues[0]?.message ?? "Invalid request"),
      },
      { status: 400 },
    );
  }
  const { posting, opportunityId, notes } = parsed.data;

  try {
    const profile = await getOrSeedProfile();
    const data = profileData(profile);

    let opportunity;
    if (opportunityId) {
      opportunity = await prisma.opportunity.findUnique({ where: { id: opportunityId } });
      if (!opportunity) {
        return Response.json({ error: "Opportunity not found" }, { status: 404 });
      }
      const existing = await prisma.application.findFirst({
        where: { opportunityId },
        include: { opportunity: true },
      });
      if (existing) {
        return Response.json(
          { application: existing, alreadyTracked: true },
          { status: 200 },
        );
      }
    } else {
      const extracted = await extractOpportunity(posting!);
      opportunity = await prisma.opportunity.create({
        data: {
          domain: extracted.domain,
          title: extracted.title,
          org: extracted.org,
          location: extracted.location,
          description: posting!,
          deadline: extracted.deadline ? new Date(extracted.deadline) : null,
          tags: extracted.tags,
          source: "manual",
        },
      });
    }

    const application = await prisma.application.create({
      data: {
        opportunityId: opportunity.id,
        status: "TAILORING",
        notes: notes ?? null,
        events: { create: { type: "created", payload: { source: opportunity.source } } },
      },
    });

    const target = {
      title: opportunity.title,
      org: opportunity.org,
      summary: null,
      description: opportunity.description,
    };
    let patch = await generateTailorPatch(data, target);
    let tailored = applyTailorPatch(data, patch);
    let rendered = await renderResumePdf(tailored);

    // one-page guard: the canonical résumé is exactly one page — a tailored
    // version that overflows gets one repair pass with concrete feedback
    if (rendered.pages > 1) {
      const longBullets = [
        ...patch.work.flatMap((w) => w.highlights),
        ...patch.projects.flatMap((p) => p.highlights),
      ]
        .filter((h) => h.replace(/\*\*/g, "").length > 110)
        .map((h) => `- (${h.replace(/\*\*/g, "").length} chars) ${h}`);
      patch = await generateTailorPatch(
        data,
        target,
        `Your patch produced a ${rendered.pages}-page PDF — it MUST fit one page. Shorten these bullets to ≤ 105 characters each (tighten wording, don't drop facts):\n${longBullets.join("\n")}`,
      );
      tailored = applyTailorPatch(data, patch);
      rendered = await renderResumePdf(tailored);
    }
    // still overflowing → fall back to canonical content order/wording (always 1 page)
    const overflowed = rendered.pages > 1;
    if (overflowed) {
      tailored = data;
      rendered = await renderResumePdf(data);
    }
    const { pdf, tex } = rendered;

    const version = await prisma.resumeVersion.create({
      data: {
        profileId: profile.id,
        applicationId: application.id,
        label: [opportunity.title, opportunity.org].filter(Boolean).join(" · "),
        data: tailored as object,
        tex,
        pdf: new Uint8Array(pdf),
        rationale: overflowed
          ? `${patch.rationale}\n\n⚠ Tailored layout overflowed one page twice — this version uses the canonical wording as a safe fallback.`
          : patch.rationale,
      },
    });
    const updated = await prisma.application.update({
      where: { id: application.id },
      data: {
        status: "READY",
        events: { create: { type: "tailored", payload: { resumeVersionId: version.id } } },
      },
      include: { opportunity: true },
    });

    return Response.json(
      { application: updated, resumeVersionId: version.id, rationale: patch.rationale },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof LlmNotConfiguredError) {
      return Response.json({ error: error.message }, { status: 503 });
    }
    if (error instanceof LatexCompileError) {
      return Response.json(
        { error: `LaTeX compile failed.\n${error.log}` },
        { status: 500 },
      );
    }
    console.error("application create failed", error);
    return Response.json(
      { error: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 },
    );
  }
}
