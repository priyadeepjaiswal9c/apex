import { prisma } from "./db";
import { parseResumeData, type ResumeData } from "./resume";
import seed from "@/data/profile.seed.json";

/** Load the canonical profile, seeding it from profile.seed.json on first run. */
export async function getOrSeedProfile() {
  const data = parseResumeData(seed);
  return prisma.profile.upsert({
    where: { singletonKey: "canonical" },
    create: {
      singletonKey: "canonical",
      name: data.basics.name,
      data: data as object,
    },
    update: {},
  });
}

export function profileData(profile: { data: unknown }): ResumeData {
  return parseResumeData(profile.data);
}
