import Link from "next/link";
import { prisma } from "@/lib/db";
import { NewApplication } from "@/components/NewApplication";
import { DOMAIN_LABEL, StatusBadge } from "@/components/status";

export const dynamic = "force-dynamic";

const FUNNEL: Array<{ key: string; label: string; statuses: string[] }> = [
  { key: "active", label: "Active", statuses: ["DISCOVERED", "TAILORING", "READY"] },
  { key: "submitted", label: "Submitted", statuses: ["SUBMITTED"] },
  { key: "interview", label: "Interviews", statuses: ["INTERVIEW"] },
  { key: "offer", label: "Offers", statuses: ["OFFER", "ACCEPTED"] },
];

export default async function Dashboard() {
  const applications = await prisma.application.findMany({
    orderBy: { updatedAt: "desc" },
    include: {
      opportunity: true,
      resumeVersions: { select: { id: true }, orderBy: { createdAt: "desc" }, take: 1 },
    },
  });

  const counts = Object.fromEntries(
    FUNNEL.map((stage) => [
      stage.key,
      applications.filter((a) => stage.statuses.includes(a.status)).length,
    ]),
  );

  return (
    <div className="space-y-8">
      <div className="rise rise-1 flex flex-wrap items-end justify-between gap-6">
        <div>
          <h1 className="font-display text-4xl leading-tight">
            Mission <span className="italic text-amber">control</span>
          </h1>
          <p className="mt-1 text-[14px] text-paper-dim">
            Every opportunity, tailored and tracked.
          </p>
        </div>
        <dl className="hairline flex divide-x divide-white/8 rounded-sm border bg-ink-900/70">
          {FUNNEL.map((stage) => (
            <div key={stage.key} className="px-6 py-3 text-center">
              <dd className="font-display text-3xl text-paper">{counts[stage.key]}</dd>
              <dt className="font-mono text-[10px] uppercase tracking-[0.18em] text-ink-300">
                {stage.label}
              </dt>
            </div>
          ))}
        </dl>
      </div>

      <div className="rise rise-2">
        <NewApplication />
      </div>

      <section className="rise rise-3">
        <h2 className="mb-3 font-mono text-[12px] uppercase tracking-[0.2em] text-paper-dim">
          Applications
        </h2>
        {applications.length === 0 ? (
          <div className="hairline rounded-sm border border-dashed bg-ink-900/40 p-10 text-center">
            <p className="font-display text-xl italic text-paper-dim">
              Nothing in flight yet.
            </p>
            <p className="mt-1 text-[13px] text-ink-300">
              Paste your first posting above — the engine does the rest.
            </p>
          </div>
        ) : (
          <ul className="hairline divide-y divide-white/8 rounded-sm border bg-ink-900/70">
            {applications.map((app) => (
              <li key={app.id}>
                <Link
                  href={`/applications/${app.id}`}
                  className="flex items-center gap-4 px-5 py-4 transition-colors hover:bg-ink-850"
                >
                  <span className="w-20 shrink-0 font-mono text-[10px] uppercase tracking-[0.15em] text-ink-300">
                    {DOMAIN_LABEL[app.opportunity.domain] ?? app.opportunity.domain}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-medium text-paper">
                      {app.opportunity.title}
                    </span>
                    <span className="block truncate text-[12px] text-ink-300">
                      {[app.opportunity.org, app.opportunity.location]
                        .filter(Boolean)
                        .join(" · ") || "—"}
                    </span>
                  </span>
                  {app.opportunity.deadline && (
                    <span className="hidden shrink-0 font-mono text-[11px] text-ink-300 sm:block">
                      due {app.opportunity.deadline.toISOString().slice(0, 10)}
                    </span>
                  )}
                  <span className="w-28 shrink-0 text-right">
                    <StatusBadge status={app.status} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
