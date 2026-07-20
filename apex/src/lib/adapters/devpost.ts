import { FETCH_HEADERS, stripHtml, type Adapter, type DiscoveredOpportunity } from "./types";

interface DevpostHackathon {
  id: number;
  title: string;
  url: string;
  submission_period_dates?: string;
  themes?: Array<{ name: string }>;
  displayed_location?: { location?: string };
  organization_name?: string;
  prize_amount?: string;
  registrations_count?: number;
  open_state?: string;
}

/** "May 19 - Aug 17, 2026" → Date(Aug 17, 2026) — best effort. */
function parseDeadline(period?: string): Date | undefined {
  if (!period) return undefined;
  const end = period.split(/[-–]/).pop()?.trim();
  if (!end) return undefined;
  const withYear = /\d{4}/.test(end) ? end : `${end}, ${new Date().getFullYear()}`;
  const parsed = new Date(withYear);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
}

export const devpostAdapter: Adapter = {
  id: "devpost",
  label: "Devpost",
  domain: "HACKATHON",
  async discover(): Promise<DiscoveredOpportunity[]> {
    const results: DiscoveredOpportunity[] = [];
    for (const page of [1, 2]) {
      const res = await fetch(
        `https://devpost.com/api/hackathons?status[]=open&page=${page}`,
        { headers: FETCH_HEADERS, signal: AbortSignal.timeout(20_000) },
      );
      if (!res.ok) throw new Error(`Devpost request failed (HTTP ${res.status})`);
      const body = (await res.json()) as { hackathons?: DevpostHackathon[] };
      for (const h of body.hackathons ?? []) {
        const themes = (h.themes ?? []).map((t) => t.name);
        const prize = stripHtml(h.prize_amount ?? "");
        results.push({
          source: "devpost",
          externalId: String(h.id),
          domain: "HACKATHON",
          title: h.title,
          org: h.organization_name || "Devpost",
          url: h.url,
          location: h.displayed_location?.location,
          deadline: parseDeadline(h.submission_period_dates),
          tags: themes,
          description: [
            `${h.title} — hackathon on Devpost.`,
            h.submission_period_dates ? `Submission period: ${h.submission_period_dates}.` : "",
            h.displayed_location?.location ? `Location: ${h.displayed_location.location}.` : "",
            themes.length ? `Themes: ${themes.join(", ")}.` : "",
            prize ? `Prizes: ${prize}.` : "",
            h.registrations_count ? `${h.registrations_count} participants registered.` : "",
          ]
            .filter(Boolean)
            .join(" "),
        });
      }
      if ((body.hackathons ?? []).length === 0) break;
    }
    return results;
  },
};
