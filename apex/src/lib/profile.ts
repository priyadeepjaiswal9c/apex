import { prisma } from "./db";
import { parseResumeData, type ResumeData } from "./resume";
import seed from "@/data/profile.seed.json";

/** Load the canonical profile, seeding it from profile.seed.json on first run. */
export async function getOrSeedProfile() {
  const existing = await prisma.profile.findFirst({ orderBy: { createdAt: "asc" } });
  if (existing) return existing;
  const data = parseResumeData(seed);
  return prisma.profile.create({
    data: { name: data.basics.name, data: data as object },
  });
}

export function profileData(profile: { data: unknown }): ResumeData {
  return parseResumeData(profile.data);
}
