import { prisma } from "../db";
import type { ResumeData } from "../resume";
import { devpostAdapter } from "./devpost";
import { arbeitnowAdapter, remoteokAdapter } from "./jobs";
import type { Adapter } from "./types";

export const ADAPTERS: Adapter[] = [devpostAdapter, remoteokAdapter, arbeitnowAdapter];

export interface DiscoveryResult {
  adapter: string;
  found: number;
  upserted: number;
  error?: string;
}

/** Run every adapter, tolerating per-adapter failures; upsert by (source, externalId). */
export async function runDiscovery(): Promise<DiscoveryResult[]> {
  const results: DiscoveryResult[] = [];
  for (const adapter of ADAPTERS) {
    try {
      const found = await adapter.discover();
      let upserted = 0;
      for (const opp of found) {
        await prisma.opportunity.upsert({
          where: {
            source_externalId: { source: opp.source, externalId: opp.externalId },
          },
          create: {
            source: opp.source,
            externalId: opp.externalId,
            domain: opp.domain,
            title: opp.title,
            org: opp.org ?? null,
            url: opp.url ?? null,
            location: opp.location ?? null,
            description: opp.description,
            deadline: opp.deadline ?? null,
            tags: opp.tags,
          },
          update: {
            title: opp.title,
            description: opp.description,
            deadline: opp.deadline ?? null,
            tags: opp.tags,
          },
        });
        upserted++;
      }
      results.push({ adapter: adapter.id, found: found.length, upserted });
    } catch (error) {
      results.push({
        adapter: adapter.id,
        found: 0,
        upserted: 0,
        error: error instanceof Error ? error.message : "failed",
      });
    }
  }
  await prisma.event.create({
    data: { type: "discovery", payload: results as object[] },
  });
  return results;
}

/** Cheap deterministic relevance: profile-keyword overlap. 0–100. */
export function relevanceScore(
  profile: ResumeData,
  opp: { title: string; tags: string[]; description: string },
): { score: number; matched: string[] } {
  const profileKeywords = new Set(
    [
      ...profile.skills.flatMap((g) => g.keywords),
      ...profile.projects.flatMap((p) => p.keywords),
      ...profile.work.flatMap((w) => w.keywords),
    ]
      .flatMap((k) => k.split(/[\s/(),]+/))
      .map((k) => k.toLowerCase().replace(/[^a-z0-9+#.]/g, ""))
      .filter((k) => k.length > 1),
  );
  const oppText = `${opp.title} ${opp.tags.join(" ")} ${opp.description}`.toLowerCase();
  const oppTokens = new Set(
    oppText.split(/[\s/(),.;:!?"']+/).map((t) => t.replace(/[^a-z0-9+#.]/g, "")),
  );
  const matched = [...profileKeywords].filter((k) => oppTokens.has(k));
  const score = Math.min(100, Math.round((matched.length / 6) * 100));
  return { score, matched: matched.slice(0, 8) };
}
