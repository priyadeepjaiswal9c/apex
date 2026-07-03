import { ZodError } from "zod";
import { prisma } from "@/lib/db";
import { getOrSeedProfile } from "@/lib/profile";
import { parseResumeData } from "@/lib/resume";

export async function GET() {
  const profile = await getOrSeedProfile();
  return Response.json({ id: profile.id, name: profile.name, data: profile.data });
}

export async function PUT(request: Request) {
  const body = await request.json().catch(() => null);
  if (!body) return Response.json({ error: "Invalid JSON" }, { status: 400 });
  try {
    const data = parseResumeData(body);
    const profile = await getOrSeedProfile();
    const updated = await prisma.profile.update({
      where: { id: profile.id },
      data: { name: data.basics.name, data: data as object },
    });
    return Response.json({ id: updated.id, name: updated.name, data: updated.data });
  } catch (error) {
    if (error instanceof ZodError) {
      const issue = error.issues[0];
      return Response.json(
        { error: `Invalid profile: ${issue?.path.join(".")} — ${issue?.message}` },
        { status: 400 },
      );
    }
    throw error;
  }
}
