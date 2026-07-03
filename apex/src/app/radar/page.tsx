import { relevanceScore } from "@/lib/adapters";
import { prisma } from "@/lib/db";
import { getOrSeedProfile, profileData } from "@/lib/profile";
import { RefreshRadar, TrackButton } from "@/components/RadarControls";
import { DOMAIN_LABEL } from "@/components/status";

export const dynamic = "force-dynamic";

const DOMAINS = ["HACKATHON", "INTERNSHIP", "JOB"] as const;

export default async function RadarPage() {
  const profile = await getOrSeedProfile();
  const data = profileData(profile);

  const discovered = await prisma.opportunity.findMany({
    where: { source: { not: "manual" }, applications: { none: {} } },
    orderBy: { updatedAt: "desc" },
    take: 200,
  });

  const scored = discovered
    .map((opp) => ({ opp, ...relevanceScore(data, opp) }))
    .sort((a, b) => b.score - a.score);

  return (
    <div className="space-y-8">
      <div className="rise rise-1 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl leading-tight">
            Opportunity <span className="italic text-amber">radar</span>
          </h1>
          <p className="mt-1 text-[14px] text-paper-dim">
            Hackathons · internships · jobs, scanned from live sources and ranked for you.
          </p>
        </div>
        <RefreshRadar />
      </div>

      {scored.length === 0 ? (
        <div className="rise rise-2 hairline rounded-sm border border-dashed bg-ink-900/40 p-10 text-center">
          <p className="font-display text-xl italic text-paper-dim">Radar is empty.</p>
          <p className="mt-1 text-[13px] text-ink-300">
            Hit “Scan sources” to sweep Devpost, RemoteOK and Arbeitnow.
          </p>
        </div>
      ) : (
        DOMAINS.map((domain, i) => {
          const rows = scored.filter(({ opp }) => opp.domain === domain);
          if (rows.length === 0) return null;
          return (
            <section key={domain} className={`rise rise-${Math.min(i + 2, 4)}`}>
              <h2 className="mb-3 font-mono text-[12px] uppercase tracking-[0.2em] text-paper-dim">
                {DOMAIN_LABEL[domain]}s <span className="text-ink-500">· {rows.length}</span>
              </h2>
              <ul className="hairline divide-y divide-white/8 rounded-sm border bg-ink-900/70">
                {rows.slice(0, 25).map(({ opp, score, matched }) => (
                  <li key={opp.id} className="flex items-center gap-4 px-5 py-4">
                    <span
                      className={`w-10 shrink-0 text-center font-display text-xl ${
                        score >= 60 ? "text-lime" : score >= 30 ? "text-amber" : "text-ink-500"
                      }`}
                      title="relevance to your profile"
                    >
                      {score}
                    </span>
                    <span className="min-w-0 flex-1">
                      <a
                        href={opp.url ?? "#"}
                        target="_blank"
                        rel="noreferrer"
                        className="block truncate text-[15px] font-medium text-paper hover:text-amber"
                      >
                        {opp.title}
                      </a>
                      <span className="block truncate text-[12px] text-ink-300">
                        {[opp.org, opp.location].filter(Boolean).join(" · ")}
                        {matched.length > 0 && (
                          <span className="text-ink-500"> · matches {matched.slice(0, 4).join(", ")}</span>
                        )}
                      </span>
                    </span>
                    {opp.deadline && (
                      <span className="hidden shrink-0 font-mono text-[11px] text-ink-300 md:block">
                        due {opp.deadline.toISOString().slice(0, 10)}
                      </span>
                    )}
                    <span className="hidden shrink-0 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-500 sm:block">
                      {opp.source}
                    </span>
                    <TrackButton opportunityId={opp.id} />
                  </li>
                ))}
              </ul>
            </section>
          );
        })
      )}
    </div>
  );
}
