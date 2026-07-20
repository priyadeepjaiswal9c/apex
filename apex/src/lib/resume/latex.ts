/**
 * Plain-text → LaTeX conversion for the résumé renderer.
 *
 * Data files store human-readable text with a tiny rich-text convention
 * (see types.ts). Everything here is deterministic and reversible enough
 * that an LLM can edit the plain text without ever touching LaTeX.
 */

/** Escape a plain-text fragment (no rich-text markers). */
export function escapeLatex(text: string): string {
  // stash raw backslashes so later rules can't mangle their replacement
  const BS = "\u0000";
  return text
    .replace(/\\/g, BS)
    .replace(/&/g, "\\&")
    .replace(/%/g, "\\%")
    .replace(/\$/g, "\\$")
    .replace(/#/g, "\\#")
    .replace(/_/g, "\\_")
    .replace(/\{/g, "\\{")
    .replace(/\}/g, "\\}")
    .replace(/\^/g, "\\textasciicircum{}")
    .replace(/~/g, "$\\sim$") // template uses ~ as "approximately"
    .replace(/—/g, "---")
    .replace(/–/g, "--")
    .replace(new RegExp(BS, "g"), "\\textbackslash{}");
}

/**
 * Render a rich-text string: `**bold**` spans become \textbf{...},
 * everything else is escaped.
 */
export function renderRich(text: string): string {
  const parts = text.split(/\*\*(.+?)\*\*/g);
  // odd indices are the bold captures
  return parts
    .map((part, i) => (i % 2 === 1 ? `\\textbf{${escapeLatex(part)}}` : escapeLatex(part)))
    .join("");
}

/** Escape a URL for use inside \href{...}{...}. */
export function escapeUrl(url: string): string {
  // Backslashes must be stashed first: otherwise an attacker-controlled
  // `\\input` can become a live control sequence inside hyperref's argument.
  const BS = "\u0000";
  return url
    .replace(/\\/g, BS)
    .replace(/([%#&~_{}])/g, "\\$1")
    .replace(new RegExp(BS, "g"), "\\textbackslash{}");
}

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** "2026-05" | "2026-05-12" | "present" → "May 2026" | "Present" */
export function formatDate(iso: string): string {
  if (/^present$/i.test(iso)) return "Present";
  const [year, month] = iso.split("-");
  if (!month) return year;
  return `${MONTHS[Number(month) - 1]} ${year}`;
}

/** "May 2026 -- July 2026" */
export function formatDateRange(start: string, end: string): string {
  return `${formatDate(start)} -- ${formatDate(end)}`;
}
