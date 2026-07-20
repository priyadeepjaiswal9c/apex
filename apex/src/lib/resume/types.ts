import { z } from "zod";

/**
 * APEX résumé data model — JSON Resume (jsonresume.org) + x-extensions.
 *
 * Rich-text convention for all human-visible strings:
 *   **bold**  → \textbf{...}
 *   ~         → $\sim$ (approximation tilde)
 *   – / —     → -- / --- (TeX dashes)
 * Everything else is escaped for LaTeX at render time; store plain text here.
 */

const IdSchema = z.string().min(1).max(128);
const ShortTextSchema = z.string().max(160);
const TextSchema = z.string().max(500);
const SummarySchema = z.string().max(1_500);
const BulletSchema = z.string().min(1).max(500);
const KeywordSchema = z.string().min(1).max(100);

// RFC 3986's printable URI characters, with percent escapes required to be
// well-formed. In particular this excludes TeX metacharacters `\\`, `{`, `}`
// before any URL reaches the renderer.
const SAFE_URL_RE = /^[A-Za-z][A-Za-z0-9+.-]*:\/\/[A-Za-z0-9._~:/?#[\]@!$&'()*+,;=%-]+$/;
export const SafeUrlSchema = z
  .string()
  .max(2_048)
  .url()
  .refine((value) => SAFE_URL_RE.test(value) && !/%(?![0-9A-Fa-f]{2})/.test(value), {
    message: "URL contains unsafe characters",
  });

export const ProfileLinkSchema = z.object({
  network: ShortTextSchema, // "LinkedIn" | "GitHub" | ...
  username: ShortTextSchema.optional(),
  url: SafeUrlSchema,
  label: ShortTextSchema.optional(), // display text, e.g. "LinkedIn Profile"
});

export const BasicsSchema = z.object({
  name: ShortTextSchema,
  label: TextSchema.optional(), // headline, unused by the LaTeX template
  email: z.string().email().max(254),
  phone: z.string().max(40),
  url: SafeUrlSchema.optional(),
  location: z.object({
    // rendered as a single line under the name
    city: ShortTextSchema,
    region: ShortTextSchema.optional(),
    postalCode: z.string().max(32).optional(),
    countryCode: z.string().max(8).optional(),
  }),
  profiles: z.array(ProfileLinkSchema).max(12).default([]),
});

/** "2026-05" | "2026-05-12" | "present" */
export const IsoDateSchema = z
  .string()
  .regex(/^(\d{4}(-\d{2}){0,2}|present)$/i);

export const DateRangeSchema = z.object({
  startDate: IsoDateSchema,
  endDate: IsoDateSchema, // "present" allowed
});

export const EducationSchema = z.object({
  id: IdSchema,
  institution: TextSchema,
  studyType: TextSchema, // "Bachelor of Technology in ..." | "Class 12th, PCM"
  area: TextSchema.optional(),
  score: ShortTextSchema.optional(), // "CPI: 7.55" | "Percentage: 90.8%"
  ...DateRangeSchema.shape,
});

export const WorkSchema = z.object({
  id: IdSchema,
  name: TextSchema, // company
  position: TextSchema,
  location: TextSchema.optional(),
  highlights: z.array(BulletSchema).max(20),
  summary: SummarySchema.optional(),
  keywords: z.array(KeywordSchema).max(50).default([]), // for matching, not rendered
  ...DateRangeSchema.shape,
});

export const ResourceLinkSchema = z.object({
  label: ShortTextSchema, // "GitHub" | "Pitch Deck" | "Presentation" | "Live"
  url: SafeUrlSchema,
});

export const ProjectSchema = z.object({
  id: IdSchema,
  name: TextSchema,
  tagline: TextSchema.optional(), // " -- Multi-Agent Energy Supply-Chain AI" style suffix
  keywords: z.array(KeywordSchema).max(30).default([]), // tech stack shown in the heading
  links: z.array(ResourceLinkSchema).max(12).default([]),
  highlights: z.array(BulletSchema).max(20),
  summary: SummarySchema.optional(), // for the ODYSSEY feed / matching
  startDate: IsoDateSchema.optional(),
  endDate: IsoDateSchema.optional(),
  location: TextSchema.optional(),
  media: z.array(SafeUrlSchema).max(20).default([]), // ODYSSEY feed extension
});

export const AwardSchema = z.object({
  id: IdSchema,
  title: TextSchema, // bolded prefix, colon added by the renderer
  summary: SummarySchema,
  date: IsoDateSchema.optional(),
  keywords: z.array(KeywordSchema).max(30).default([]),
});

export const SkillGroupSchema = z.object({
  name: ShortTextSchema, // "Programming" | "AI/ML" | ...
  keywords: z.array(KeywordSchema).max(50),
});

export const ExtracurricularSchema = z.object({
  id: IdSchema,
  title: TextSchema,
  summary: SummarySchema,
});

export const SectionKeySchema = z.enum([
  "education",
  "work",
  "projects",
  "awards",
  "skills",
  "extracurricular",
]);

export const ResumeDataSchema = z.object({
  $schema: SafeUrlSchema.optional(),
  basics: BasicsSchema,
  education: z.array(EducationSchema).max(20),
  work: z.array(WorkSchema).max(30),
  projects: z.array(ProjectSchema).max(50),
  awards: z.array(AwardSchema).max(50),
  skills: z.array(SkillGroupSchema).max(30),
  x_extracurricular: z.array(ExtracurricularSchema).max(50).default([]),
  meta: z
    .object({
      version: z.string().max(32).default("v1"),
      canonical: z.boolean().default(false), // true only on the master profile
      sectionOrder: z.array(SectionKeySchema).optional(),
      /** section headings, override only to rename (e.g. "Achievements") */
      sectionTitles: z.record(z.string(), ShortTextSchema).optional(),
    })
    .default({ version: "v1", canonical: false }),
});

export type ProfileLink = z.infer<typeof ProfileLinkSchema>;
export type Basics = z.infer<typeof BasicsSchema>;
export type Education = z.infer<typeof EducationSchema>;
export type Work = z.infer<typeof WorkSchema>;
export type ResourceLink = z.infer<typeof ResourceLinkSchema>;
export type Project = z.infer<typeof ProjectSchema>;
export type Award = z.infer<typeof AwardSchema>;
export type SkillGroup = z.infer<typeof SkillGroupSchema>;
export type Extracurricular = z.infer<typeof ExtracurricularSchema>;
export type SectionKey = z.infer<typeof SectionKeySchema>;
export type ResumeData = z.infer<typeof ResumeDataSchema>;

export const DEFAULT_SECTION_ORDER: SectionKey[] = [
  "education",
  "work",
  "projects",
  "awards",
  "skills",
  "extracurricular",
];

export const DEFAULT_SECTION_TITLES: Record<SectionKey, string> = {
  education: "Education",
  work: "Experience",
  projects: "Projects",
  awards: "Achievements",
  skills: "Technical Skills & Coursework",
  extracurricular: "Extra Curricular",
};
