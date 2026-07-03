import { z } from "zod";
import { prisma } from "@/lib/db";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const application = await prisma.application.findUnique({
    where: { id },
    include: {
      opportunity: true,
      resumeVersions: {
        select: { id: true, label: true, rationale: true, createdAt: true },
        orderBy: { createdAt: "desc" },
      },
      events: { orderBy: { createdAt: "desc" } },
    },
  });
  if (!application) return Response.json({ error: "Not found" }, { status: 404 });
  return Response.json(application);
}

const PatchSchema = z.object({
  status: z
    .enum([
      "DISCOVERED",
      "TAILORING",
      "READY",
      "SUBMITTED",
      "INTERVIEW",
      "OFFER",
      "ACCEPTED",
      "REJECTED",
      "WITHDRAWN",
    ])
    .optional(),
  notes: z.string().nullable().optional(),
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const parsed = PatchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid request" }, { status: 400 });

  const existing = await prisma.application.findUnique({ where: { id } });
  if (!existing) return Response.json({ error: "Not found" }, { status: 404 });

  const { status, notes } = parsed.data;
  const updated = await prisma.application.update({
    where: { id },
    data: {
      ...(status ? { status } : {}),
      ...(notes !== undefined ? { notes } : {}),
      ...(status === "SUBMITTED" && !existing.submittedAt
        ? { submittedAt: new Date() }
        : {}),
      events: status
        ? { create: { type: "status_change", payload: { from: existing.status, to: status } } }
        : undefined,
    },
    include: { opportunity: true },
  });
  return Response.json(updated);
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const application = await prisma.application.findUnique({ where: { id } });
  if (!application) return Response.json({ error: "Not found" }, { status: 404 });
  // deleting the opportunity cascades to the application + events
  await prisma.opportunity.delete({ where: { id: application.opportunityId } });
  return new Response(null, { status: 204 });
}
