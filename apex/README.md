# APEX — Autonomous Career Agent

One hub for **jobs + internships + hackathons** with a LaTeX-native résumé-tailoring core.
Paste a posting → APEX extracts it, tailors your résumé (content only — the template, layout,
and ATS-parsability are preserved), compiles a PDF, and tracks the application through the
full funnel. Publishes the [ODYSSEY content feed](../../SHARED-INTERFACES.md) at `/feed.json`.

## Architecture

**Spine + adapters.**

- **Spine** — Profile ("Living You" career graph, JSON Resume + extensions) · Résumé core
  (JSON → LaTeX → PDF) · Tracker (opportunity → application funnel) · Event log (the outcome-
  learning substrate).
- **Adapters** — each opportunity channel plugs into the same spine. P1 ships the manual
  paste adapter; hackathon/internship/job discovery adapters and the assisted-apply browser
  extension come next (see `../BUILD_STATE.md`).

### Résumé core

- `src/lib/resume/types.ts` — zod data model (JSON Resume + `x_` extensions). Bullets use a
  tiny rich-text convention: `**bold**`, `~` ≈, `–` ranges.
- `src/lib/resume/template.ts` — faithful reproduction of the sb2nov / Jake Gutierrez
  template in `../../main.tex`, incl. `\pdfgentounicode=1` (ATS-parsable text layer).
- `src/lib/resume/compile.ts` — pdflatex wrapper (TinyTeX/MacTeX autodetected, or set
  `PDFLATEX_PATH`).
- `src/lib/tailor/` — two-stage LLM pipeline: **extraction** (cheap model) → **tailor patch**
  (strong model). The model returns a *patch* keyed by entry ids — rewritten bullets,
  reordering, inclusion flags — never a full résumé, so contact info and structure can't be
  corrupted. Guards reject invented skills.

## Setup

Prereqs: Node 20+, Postgres running locally, a LaTeX distribution with `pdflatex`
(TinyTeX: `curl -sL https://yihui.org/tinytex/install-bin-unix.sh | sh`).

```bash
cd apex
npm install
# .env: set DATABASE_URL (defaults to local postgres apex_dev) and ANTHROPIC_API_KEY
npx prisma migrate dev
npm run dev            # → http://localhost:3000
```

The profile seeds itself from `src/data/profile.seed.json` on first request. Edit it live on
the **Living You** page.

Without `ANTHROPIC_API_KEY`, everything works except extraction/tailoring (those endpoints
return a clear 503).

## CLI render (no server needed)

```bash
npm run render         # seed JSON → out/Priyadeep_Jaiswal_Resume.pdf (+ .tex)
```

## API

| Route | What |
|---|---|
| `POST /api/applications` `{posting}` | posting → extract → tailor → PDF → tracked application |
| `GET /api/applications` · `PATCH /api/applications/:id` | list / update status + notes |
| `GET /api/resume-versions/:id/pdf` | tailored PDF (`?download=1` to download) |
| `GET/PUT /api/profile` · `GET /api/profile/pdf` | canonical profile / rendered PDF |
| `GET /feed.json` | ODYSSEY content feed (JSON Resume + extensions, v1) |

## Models

Tiered per the APEX doctrine — `claude-haiku-4-5` for extraction, `claude-opus-4-8` for
tailoring (override with `APEX_EXTRACT_MODEL` / `APEX_TAILOR_MODEL`). When
`ANTHROPIC_API_KEY` is absent, APEX falls back to **Gemini** via `GEMINI_API_KEY`
(`gemini-flash-latest` by default; override with `APEX_GEMINI_EXTRACT_MODEL` /
`APEX_GEMINI_TAILOR_MODEL`).

Tailored output is protected by a **one-page guard**: the compiled PDF's page count is
checked, an overflow triggers one repair pass with concrete bullet-length feedback, and a
second overflow falls back to canonical wording (never ships a 2-page résumé).

## Deploy

Single Docker image (Next.js standalone + TinyTeX) — Vercel serverless can't run pdflatex;
use Fly.io / Railway / Render + Supabase Postgres. (Dockerfile lands with P4 productization;
hosting account + domain are in the Human Review queue.)
