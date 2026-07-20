import type { ResumeData } from "./resume";

/**
 * APEX → ODYSSEY content feed, per ../../docs/SHARED-INTERFACES.md §1.
 * JSON Resume schema + extensions, versioned v1. ODYSSEY is read-only;
 * APEX owns writes.
 */
export function buildFeed(data: ResumeData) {
  const strip = (text: string) => text.replace(/\*\*(.+?)\*\*/g, "$1");
  return {
    version: "v1",
    generatedAt: new Date().toISOString(),
    basics: {
      name: data.basics.name,
      label: data.basics.label ?? null,
      email: data.basics.email,
      phone: data.basics.phone,
      location: data.basics.location,
      profiles: data.basics.profiles,
    },
    links: Object.fromEntries(
      data.basics.profiles.map((p) => [p.network.toLowerCase(), p.url]),
    ),
    work: data.work.map((w) => ({
      name: w.name,
      position: w.position,
      location: w.location ?? null,
      startDate: w.startDate,
      endDate: w.endDate,
      highlights: w.highlights.map(strip),
      keywords: w.keywords,
    })),
    education: data.education.map((e) => ({
      institution: e.institution,
      studyType: e.studyType,
      area: e.area ?? null,
      score: e.score ?? null,
      startDate: e.startDate,
      endDate: e.endDate,
    })),
    projects: data.projects.map((p) => ({
      name: p.name,
      summary: p.summary ?? p.tagline ?? null,
      tags: p.keywords,
      links: p.links,
      repo: p.links.find((l) => l.label.toLowerCase() === "github")?.url ?? null,
      media: p.media,
      highlights: p.highlights.map(strip),
      startDate: p.startDate ?? null,
      endDate: p.endDate ?? null,
      location: p.location ?? null,
    })),
    skills: data.skills,
    awards: data.awards.map((a) => ({
      title: a.title,
      summary: strip(a.summary),
      date: a.date ?? null,
    })),
    hackathons: [],
    x_extracurricular: data.x_extracurricular.map((x) => ({
      title: x.title,
      summary: strip(x.summary),
    })),
  };
}
