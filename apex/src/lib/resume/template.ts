import {
  DEFAULT_SECTION_ORDER,
  DEFAULT_SECTION_TITLES,
  type ResumeData,
  type SectionKey,
} from "./types";
import { escapeLatex, escapeUrl, formatDateRange, renderRich } from "./latex";

/**
 * Renders ResumeData to the sb2nov / Jake Gutierrez LaTeX template — a
 * faithful reproduction of ../../main.tex (same preamble, custom commands,
 * spacing tweaks, and \pdfgentounicode=1 for ATS parsability).
 */

const PREAMBLE = String.raw`%-------------------------
% Resume in Latex
% Author : Jake Gutierrez
% Based off of: https://github.com/sb2nov/resume
% Rendered by APEX resume-core
% License : MIT
%------------------------

\documentclass[letterpaper,11pt]{article}

\usepackage{latexsym}
\usepackage[T1]{fontenc}
\usepackage{lmodern} % scalable fonts so 10.5pt \small works in pdfLaTeX
\usepackage[empty]{fullpage}
\usepackage{titlesec}
\usepackage{marvosym}
\usepackage[usenames,dvipsnames]{color}
\usepackage{verbatim}
\usepackage{enumitem}
\usepackage[hidelinks]{hyperref}
\usepackage{fancyhdr}
\usepackage[english]{babel}
\usepackage{tabularx}
\usepackage{fontawesome5}
\usepackage{multicol}
\setlength{\multicolsep}{-3.0pt}
\setlength{\columnsep}{-1pt}
\input{glyphtounicode}

\pagestyle{fancy}
\fancyhf{} % clear all header and footer fields
\fancyfoot{}
\renewcommand{\headrulewidth}{0pt}
\renewcommand{\footrulewidth}{0pt}

% Adjust margins
\addtolength{\oddsidemargin}{-0.6in}
\addtolength{\evensidemargin}{-0.5in}
\addtolength{\textwidth}{1.19in}
\addtolength{\topmargin}{-.7in}
\addtolength{\textheight}{1.4in}

\urlstyle{same}

\raggedbottom
\raggedright
\setlength{\tabcolsep}{0in}

% Sections formatting
\titleformat{\section}{
  \vspace{-4pt}\scshape\raggedright\large\bfseries
}{}{0em}{}[\color{black}\titlerule \vspace{-5pt}]

% Ensure that generate pdf is machine readable/ATS parsable
\pdfgentounicode=1

%-------------------------
% Custom commands
\newcommand{\resumeItem}[1]{
  \item\small{
    {#1 \vspace{-2pt}}
  }
}

\newcommand{\resumeSubheading}[4]{
  \vspace{-2pt}\item
    \begin{tabular*}{1.0\textwidth}[t]{l@{\extracolsep{\fill}}r}
      \textbf{#1} & \textbf{\small #2} \\
      \textit{\small#3} & \textit{\small #4} \\
    \end{tabular*}\vspace{-7pt}
}

\newcommand{\resumeSubSubheading}[2]{
    \item
    \begin{tabular*}{0.97\textwidth}{l@{\extracolsep{\fill}}r}
      \textit{\small#1} & \textit{\small #2} \\
    \end{tabular*}\vspace{-7pt}
}

\newcommand{\resumeProjectHeading}[2]{
    \item
    \begin{tabular*}{1.001\textwidth}{l@{\extracolsep{\fill}}r}
      \small#1 & \textbf{\small #2}\\
    \end{tabular*}\vspace{-7pt}
}

\newcommand{\resumeSubItem}[1]{\resumeItem{#1}\vspace{-4pt}}

\renewcommand\labelitemi{$\vcenter{\hbox{\tiny$\bullet$}}$}
\renewcommand\labelitemii{$\vcenter{\hbox{\tiny$\bullet$}}$}

\newcommand{\resumeSubHeadingListStart}{\begin{itemize}[leftmargin=0.0in, label={}]}
\newcommand{\resumeSubHeadingListEnd}{\end{itemize}}
\newcommand{\resumeItemListStart}{\begin{itemize}}
\newcommand{\resumeItemListEnd}{\end{itemize}\vspace{-5pt}}

%-------------------------------------------
%%%%%%  RESUME STARTS HERE  %%%%%%%%%%%%%%%%%%%%%%%%%%%%

% Bump \small body text from 10pt to 10.5pt for readability
\renewcommand{\small}{\fontsize{10.5pt}{12.8pt}\selectfont}

\begin{document}
`;

function renderHeading(data: ResumeData): string {
  const { basics } = data;
  const loc = [
    basics.location.city,
    basics.location.region,
    basics.location.postalCode,
  ]
    .filter(Boolean)
    .map((part) => escapeLatex(part as string))
    .join(", ");

  const contact: string[] = [
    String.raw`\raisebox{-0.1\height}\faPhone\ ${escapeLatex(basics.phone)}`,
    String.raw`\href{${escapeUrl(`mailto:${basics.email}`)}}{\raisebox{-0.2\height}\faEnvelope\  \underline{${escapeLatex(basics.email)}}}`,
  ];
  for (const profile of basics.profiles) {
    const icon =
      profile.network.toLowerCase() === "linkedin"
        ? "\\faLinkedin"
        : profile.network.toLowerCase() === "github"
          ? "\\faGithub"
          : "\\faGlobe";
    const label = escapeLatex(profile.label ?? `${profile.network} Profile`);
    contact.push(
      String.raw`\href{${escapeUrl(profile.url)}}{\raisebox{-0.2\height}${icon}\ \underline{${label}}}`,
    );
  }

  return [
    String.raw`%----------HEADING----------`,
    String.raw`\begin{center}`,
    String.raw`    {\Huge \scshape ${escapeLatex(basics.name)}} \\ \vspace{1pt}`,
    String.raw`    ${loc} \\ \vspace{1pt}`,
    String.raw`    \small ${contact.join(" ~\n    ")}`,
    String.raw`    \vspace{-8pt}`,
    String.raw`\end{center}`,
  ].join("\n");
}

function renderEducation(data: ResumeData, title: string): string {
  const entries = data.education
    .map((edu) => {
      const line2 = edu.area ? `${edu.studyType} in ${edu.area}` : edu.studyType;
      return [
        String.raw`    \resumeSubheading`,
        String.raw`      {${escapeLatex(edu.institution)}}{${formatDateRange(edu.startDate, edu.endDate)}}`,
        String.raw`      {${escapeLatex(line2)}}{${edu.score ? `\\textbf{${escapeLatex(edu.score)}}` : ""}}`,
      ].join("\n");
    })
    .join("\n");
  return [
    String.raw`%-----------EDUCATION-----------`,
    String.raw`\section{${escapeLatex(title)}}`,
    String.raw`  \resumeSubHeadingListStart`,
    entries,
    String.raw`  \resumeSubHeadingListEnd`,
  ].join("\n");
}

function renderWork(data: ResumeData, title: string): string {
  const entries = data.work
    .map((job) => {
      const bullets = job.highlights
        .map((h) => String.raw`        \resumeItem{${renderRich(h)}}`)
        .join("\n");
      return [
        String.raw`    \resumeSubheading`,
        String.raw`      {${escapeLatex(job.name)}}{${formatDateRange(job.startDate, job.endDate)}}`,
        String.raw`      {${escapeLatex(job.position)}}{${escapeLatex(job.location ?? "")}}`,
        String.raw`      \resumeItemListStart`,
        bullets,
        String.raw`      \resumeItemListEnd`,
      ].join("\n");
    })
    .join("\n");
  return [
    String.raw`%-----------EXPERIENCE-----------`,
    String.raw`\section{${escapeLatex(title)}}`,
    String.raw`  \resumeSubHeadingListStart`,
    entries,
    String.raw`  \resumeSubHeadingListEnd`,
    String.raw`\vspace{-16pt}`,
  ].join("\n");
}

function renderProjects(data: ResumeData, title: string): string {
  const entries = data.projects.map((project) => {
    const headingParts: string[] = [];
    const name = project.tagline
      ? `${project.name} -- ${project.tagline}`
      : project.name;
    headingParts.push(`\\textbf{${escapeLatex(name)}}`);
    if (project.keywords.length > 0) {
      headingParts.push(`\\emph{${escapeLatex(project.keywords.join(", "))}}`);
    }
    for (const link of project.links) {
      headingParts.push(
        String.raw`\emph{{\href{${escapeUrl(link.url)}}{\textbf{${escapeLatex(link.label)}}}}}`,
      );
    }
    const bullets = project.highlights
      .map((h) => String.raw`            \resumeItem{${renderRich(h)}}`)
      .join("\n");
    return [
      String.raw`      \resumeProjectHeading`,
      String.raw`          {${headingParts.join(" $|$ ")}}{}`,
      String.raw`          \resumeItemListStart`,
      bullets,
      String.raw`        \resumeItemListEnd`,
    ].join("\n");
  });
  return [
    String.raw`%-----------PROJECTS-----------`,
    String.raw`\section{${escapeLatex(title)}}`,
    String.raw`    \vspace{-5pt}`,
    String.raw`    \resumeSubHeadingListStart`,
    entries.join("\n          \\vspace{-13pt}\n"),
    String.raw`    \resumeSubHeadingListEnd`,
    String.raw`\vspace{-16pt}`,
  ].join("\n");
}

function renderAwards(data: ResumeData, title: string): string {
  const items = data.awards
    .map(
      (award) =>
        String.raw`    \small{\item{\textbf{${escapeLatex(award.title)}:} ${renderRich(award.summary)}}}`,
    )
    .join("\n");
  return [
    String.raw`%-----------ACHIEVEMENTS-----------`,
    String.raw`\section{${escapeLatex(title)}}`,
    String.raw` \begin{itemize}[leftmargin=0.15in, itemsep=-2pt]`,
    items,
    String.raw` \end{itemize}`,
    String.raw`\vspace{-17pt}`,
  ].join("\n");
}

function renderSkills(data: ResumeData, title: string): string {
  const lines = data.skills
    .map(
      (group) =>
        String.raw`     \textbf{${escapeLatex(group.name)}:}{ ${escapeLatex(group.keywords.join(", "))}} \\`,
    )
    .join("\n");
  return [
    String.raw`%-----------PROGRAMMING SKILLS-----------`,
    String.raw`\section{${escapeLatex(title)}}`,
    String.raw` \begin{itemize}[leftmargin=0.15in, label={}]`,
    String.raw`    \small{\item{`,
    lines,
    String.raw`    }}`,
    String.raw` \end{itemize}`,
    String.raw` \vspace{-18pt}`,
  ].join("\n");
}

function renderExtracurricular(data: ResumeData, title: string): string {
  const items = data.x_extracurricular
    .map(
      (activity) =>
        String.raw`    \small{\item{\textbf{${escapeLatex(activity.title)}:} ${renderRich(activity.summary)}}}`,
    )
    .join("\n");
  return [
    String.raw`%-----------INVOLVEMENT-----------`,
    String.raw`\section{${escapeLatex(title)}}`,
    String.raw` \begin{itemize}[leftmargin=0.15in, itemsep=-2pt]`,
    items,
    String.raw` \end{itemize}`,
  ].join("\n");
}

const SECTION_RENDERERS: Record<
  SectionKey,
  (data: ResumeData, title: string) => string
> = {
  education: renderEducation,
  work: renderWork,
  projects: renderProjects,
  awards: renderAwards,
  skills: renderSkills,
  extracurricular: renderExtracurricular,
};

function sectionIsEmpty(data: ResumeData, key: SectionKey): boolean {
  switch (key) {
    case "education":
      return data.education.length === 0;
    case "work":
      return data.work.length === 0;
    case "projects":
      return data.projects.length === 0;
    case "awards":
      return data.awards.length === 0;
    case "skills":
      return data.skills.length === 0;
    case "extracurricular":
      return data.x_extracurricular.length === 0;
  }
}

/** Full .tex document for a résumé. */
export function renderLatex(data: ResumeData): string {
  const order = data.meta?.sectionOrder ?? DEFAULT_SECTION_ORDER;
  const titles = { ...DEFAULT_SECTION_TITLES, ...data.meta?.sectionTitles };

  const sections = order
    .filter((key) => !sectionIsEmpty(data, key))
    .map((key) => SECTION_RENDERERS[key](data, titles[key]));

  return [PREAMBLE, renderHeading(data), "", sections.join("\n"), "", "\\end{document}", ""].join(
    "\n",
  );
}
