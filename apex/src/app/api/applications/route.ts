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

function isRetryableTransactionError(error: unknown): boolean {
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String(error.code)
      : "";
  return code === "P2002" || code === "P2034";
}

async function claimApplication(opportunityId: string, notes?: string) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await prisma.$transaction(
        async (tx) => {
          const existing = await tx.application.findUnique({
            where: { opportunityId },
            include: { opportunity: true },
          });
          if (existing && existing.status !== "FAILED") {
            return { application: existing, claimed: false };
          }
          if (existing) {
            const application = await tx.application.update({
              where: { id: existing.id },
              data: {
                status: "TAILORING",
                notes: notes ?? existing.notes,
                events: { create: { type: "tailoring_retried" } },
              },
              include: { opportunity: true },
            });
            return { application, claimed: true };
          }
          const application = await tx.application.create({
            data: {
              opportunityId,
              status: "TAILORING",
              notes: notes ?? null,
              events: { create: { type: "created" } },
            },
            include: { opportunity: true },
          });
          return { application, claimed: true };
        },
        { isolationLevel: "Serializable" },
      );
    } catch (error) {
      if (attempt < 2 && isRetryableTransactionError(error)) continue;
      throw error;
    }
  }
  throw new Error("Could not claim application for tailoring");
}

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
  let activeApplicationId: string | undefined;
  let activeOpportunityId: string | undefined;

  try {
    const profile = await getOrSeedProfile();
    const data = profileData(profile);

    let opportunity;
    if (opportunityId) {
      opportunity = await prisma.opportunity.findUnique({ where: { id: opportunityId } });
      if (!opportunity) {
        return Response.json({ error: "Opportunity not found" }, { status: 404 });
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

    const claimed = await claimApplication(opportunity.id, notes);
    if (!claimed.claimed) {
      return Response.json(
        { application: claimed.application, alreadyTracked: true },
        { status: 200 },
      );
    }
    const application = claimed.application;
    activeApplicationId = application.id;
    activeOpportunityId = opportunity.id;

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
      if (rendered.pages > 1) {
        throw new Error(
          `Canonical résumé is ${rendered.pages} pages; refusing to mark this application READY`,
        );
      }
    }
    const { pdf, tex } = rendered;

    const { version, updated } = await prisma.$transaction(async (tx) => {
      const version = await tx.resumeVersion.create({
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
      const updated = await tx.application.update({
        where: { id: application.id },
        data: {
          status: "READY",
          events: { create: { type: "tailored", payload: { resumeVersionId: version.id } } },
        },
        include: { opportunity: true },
      });
      return { version, updated };
    });

    return Response.json(
      { application: updated, resumeVersionId: version.id, rationale: patch.rationale },
      { status: 201 },
    );
  } catch (error) {
    if (activeApplicationId) {
      await prisma.application
        .updateMany({
          where: { id: activeApplicationId, status: "TAILORING" },
          data: { status: "FAILED" },
        })
        .then(async ({ count }) => {
          if (count > 0) {
            await prisma.event.create({
              data: {
                applicationId: activeApplicationId,
                type: "tailoring_failed",
                payload: { message: error instanceof Error ? error.message : "unknown failure" },
              },
            });
          }
        })
        .catch((statusError) => console.error("failed to mark application FAILED", statusError));
    }
    const retry = activeOpportunityId
      ? { applicationId: activeApplicationId, opportunityId: activeOpportunityId, retryable: true }
      : {};
    if (error instanceof LlmNotConfiguredError) {
      return Response.json({ error: error.message, ...retry }, { status: 503 });
    }
    if (error instanceof LatexCompileError) {
      console.error("application LaTeX compile failed", error.log);
      return Response.json({ error: "Résumé PDF compilation failed", ...retry }, { status: 500 });
    }
    console.error("application create failed", error);
    return Response.json(
      { error: error instanceof Error ? error.message : "Unknown error", ...retry },
      { status: 500 },
    );
  }
}
