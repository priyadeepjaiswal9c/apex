import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { DOMAIN_LABEL, StatusBadge } from "@/components/status";
import { StatusControls } from "@/components/StatusControls";

export const dynamic = "force-dynamic";

export default async function ApplicationDetail({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const app = await prisma.application.findUnique({
    where: { id },
    include: {
      opportunity: true,
      resumeVersions: {
        select: { id: true, label: true, rationale: true, createdAt: true },
        orderBy: { createdAt: "desc" },
      },
      events: { orderBy: { createdAt: "desc" }, take: 12 },
    },
  });
  if (!app) notFound();

  const version = app.resumeVersions[0];

  return (
    <div className="space-y-8">
      <div className="rise rise-1">
        <Link
          href="/"
          className="font-mono text-[11px] uppercase tracking-[0.15em] text-ink-300 hover:text-amber"
        >
          ← missions
        </Link>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-amber">
              {DOMAIN_LABEL[app.opportunity.domain] ?? app.opportunity.domain}
            </p>
            <h1 className="font-display text-3xl leading-tight">{app.opportunity.title}</h1>
            <p className="mt-1 text-[14px] text-paper-dim">
              {[app.opportunity.org, app.opportunity.location].filter(Boolean).join(" · ")}
              {app.opportunity.deadline &&
                ` · due ${app.opportunity.deadline.toISOString().slice(0, 10)}`}
            </p>
          </div>
          <StatusBadge status={app.status} />
        </div>
      </div>

      <section className="rise rise-2 space-y-2">
        <h2 className="font-mono text-[12px] uppercase tracking-[0.2em] text-paper-dim">
          Status
        </h2>
        <StatusControls
          applicationId={app.id}
          opportunityId={app.opportunityId}
          current={app.status}
        />
      </section>

      <div className="rise rise-3 grid gap-6 lg:grid-cols-5">
        <section className="space-y-6 lg:col-span-2">
          {version?.rationale && (
            <div className="hairline rounded-sm border bg-ink-900/70 p-5">
              <h2 className="mb-2 font-mono text-[12px] uppercase tracking-[0.2em] text-paper-dim">
                Tailoring rationale
              </h2>
              <p className="text-[13.5px] leading-relaxed text-paper-dim">
                {version.rationale}
              </p>
            </div>
          )}
          {app.opportunity.tags.length > 0 && (
            <div className="hairline rounded-sm border bg-ink-900/70 p-5">
              <h2 className="mb-2 font-mono text-[12px] uppercase tracking-[0.2em] text-paper-dim">
                Posting signals
              </h2>
              <div className="flex flex-wrap gap-1.5">
                {app.opportunity.tags.map((tag) => (
                  <span
                    key={tag}
                    className="hairline rounded-sm border px-2 py-0.5 font-mono text-[11px] text-paper-dim"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>
          )}
          <div className="hairline rounded-sm border bg-ink-900/70 p-5">
            <h2 className="mb-2 font-mono text-[12px] uppercase tracking-[0.2em] text-paper-dim">
              Log
            </h2>
            <ul className="space-y-1.5">
              {app.events.map((event) => (
                <li key={event.id} className="font-mono text-[11px] text-ink-300">
                  <span className="text-ink-500">
                    {event.createdAt.toISOString().slice(0, 16).replace("T", " ")}
                  </span>{" "}
                  {event.type}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="lg:col-span-3">
          <div className="mb-2 flex items-baseline justify-between">
            <h2 className="font-mono text-[12px] uppercase tracking-[0.2em] text-paper-dim">
              Tailored résumé
            </h2>
            {version && (
              <a
                href={`/api/resume-versions/${version.id}/pdf?download=1`}
                className="font-mono text-[11px] uppercase tracking-[0.15em] text-amber hover:text-amber-bright"
              >
                download pdf ↓
              </a>
            )}
          </div>
          {version ? (
            <iframe
              src={`/api/resume-versions/${version.id}/pdf`}
              title="Tailored résumé PDF"
              className="hairline h-[75vh] w-full rounded-sm border bg-white"
            />
          ) : (
            <div className="hairline rounded-sm border border-dashed bg-ink-900/40 p-10 text-center">
              <p className="font-display text-lg italic text-paper-dim">
                No résumé version yet.
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
