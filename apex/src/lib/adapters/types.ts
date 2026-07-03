export type AdapterDomain = "HACKATHON" | "INTERNSHIP" | "JOB";

export interface DiscoveredOpportunity {
  source: string;
  externalId: string;
  domain: AdapterDomain;
  title: string;
  org?: string;
  url?: string;
  location?: string;
  description: string;
  deadline?: Date;
  tags: string[];
}

/**
 * An adapter is one opportunity channel speaking to the spine.
 * discover() returns current open opportunities; the registry dedupes
 * by (source, externalId) and upserts into the Opportunity table.
 */
export interface Adapter {
  id: string;
  label: string;
  domain: AdapterDomain;
  discover(): Promise<DiscoveredOpportunity[]>;
}

export function stripHtml(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6])>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#?\w+;/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export const FETCH_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) APEX-career-agent/0.1 (personal use)",
  Accept: "application/json",
};
