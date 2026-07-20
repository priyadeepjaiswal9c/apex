import { FETCH_HEADERS, stripHtml, type Adapter, type DiscoveredOpportunity } from "./types";

/**
 * RemoteOK + Arbeitnow feeds. Both are free JSON APIs. Software-relevant
 * postings become JOBs; intern/working-student titles become INTERNSHIPs.
 */

const SOFTWARE_RE =
  /engineer|developer|software|full.?stack|front.?end|back.?end|data|ai\b|\bml\b|machine learning|devops|typescript|python|react|node/i;
const INTERN_RE = /\bintern(ship)?\b|working student|werkstudent|graduate program|trainee/i;

interface RemoteOkJob {
  id?: string | number;
  position?: string;
  company?: string;
  location?: string;
  tags?: string[];
  url?: string;
  description?: string;
  date?: string;
}

async function fetchRemoteOk(): Promise<DiscoveredOpportunity[]> {
  const res = await fetch("https://remoteok.com/api", {
    headers: FETCH_HEADERS,
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`RemoteOK request failed (HTTP ${res.status})`);
  const body = (await res.json()) as RemoteOkJob[];
  return body
    .filter((j) => j && typeof j === "object" && j.position && j.id)
    .map((j): DiscoveredOpportunity | null => {
      const text = `${j.position} ${(j.tags ?? []).join(" ")}`;
      const isIntern = INTERN_RE.test(text);
      if (!isIntern && !SOFTWARE_RE.test(text)) return null;
      return {
        source: "remoteok",
        externalId: String(j.id),
        domain: isIntern ? "INTERNSHIP" : "JOB",
        title: j.position!,
        org: j.company,
        url: j.url,
        location: j.location?.trim() || "Remote",
        tags: (j.tags ?? []).slice(0, 12),
        description: stripHtml(j.description ?? "").slice(0, 5000) || `${j.position} at ${j.company}`,
      };
    })
    .filter((j): j is DiscoveredOpportunity => Boolean(j))
    .slice(0, 40);
}

interface ArbeitnowJob {
  slug?: string;
  title?: string;
  company_name?: string;
  location?: string;
  tags?: string[];
  url?: string;
  description?: string;
  remote?: boolean;
}

async function fetchArbeitnow(): Promise<DiscoveredOpportunity[]> {
  const res = await fetch("https://arbeitnow.com/api/job-board-api", {
    headers: FETCH_HEADERS,
    redirect: "follow",
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`Arbeitnow request failed (HTTP ${res.status})`);
  const body = (await res.json()) as { data?: ArbeitnowJob[] };
  return (body.data ?? [])
    .filter((j) => j.slug && j.title)
    .map((j): DiscoveredOpportunity | null => {
      const text = `${j.title} ${(j.tags ?? []).join(" ")}`;
      const isIntern = INTERN_RE.test(text);
      if (!isIntern && !SOFTWARE_RE.test(text)) return null;
      return {
        source: "arbeitnow",
        externalId: j.slug!,
        domain: isIntern ? "INTERNSHIP" : "JOB",
        title: j.title!,
        org: j.company_name,
        url: j.url,
        location: `${j.location ?? ""}${j.remote ? " (remote)" : ""}`.trim() || undefined,
        tags: (j.tags ?? []).slice(0, 12),
        description:
          stripHtml(j.description ?? "").slice(0, 5000) || `${j.title} at ${j.company_name}`,
      };
    })
    .filter((j): j is DiscoveredOpportunity => Boolean(j))
    .slice(0, 40);
}

export const remoteokAdapter: Adapter = {
  id: "remoteok",
  label: "RemoteOK",
  domain: "JOB",
  discover: fetchRemoteOk,
};

export const arbeitnowAdapter: Adapter = {
  id: "arbeitnow",
  label: "Arbeitnow",
  domain: "JOB",
  discover: fetchArbeitnow,
};
