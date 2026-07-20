# APEX — Autonomous Career Agent

One hub for **jobs + internships + hackathons** with a LaTeX-native résumé-tailoring core.
Paste a posting → APEX extracts it, tailors your résumé (content only — the template, layout,
and ATS-parsability are preserved), compiles a PDF, and tracks the application through the
full funnel. Publishes the [ODYSSEY content feed](docs/SHARED-INTERFACES.md) at `/feed.json`.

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
| `POST /api/radar` | run discovery adapters (hackathons/internships/jobs) |
| `POST /api/fill` | map a page's form fields → truthful values (assisted apply) |
| `POST /api/auth` · `DELETE /api/auth` | passcode login / logout (P4) |
| `GET/POST /api/credentials` | encrypted credential vault — write-only secrets (P4) |
| `POST /api/billing/checkout` | billing scaffold — 501 unless enabled (P4) |
| `GET /feed.json` | ODYSSEY content feed (JSON Resume + extensions, v1) — **public** |

## Auto mode (P4 — sandboxed)

An opt-in Playwright runner that fills an application form **autonomously**, using the exact
same truthful field-mapping as assisted mode. Safety is structural:

- **Allowlist-gated** — only `localhost`, curated public test sandboxes, and the bundled mock
  form are permitted; real targets are refused before a browser launches and stay in Human
  Review (extend with `APEX_AUTO_ALLOWED_HOSTS`).
- **Isolated context** — a fresh, cookie-less browser context, so it can never act as a real
  primary account.
- **Dry-run by default** — fills the form but never submits (`--submit` only reaches
  allowlisted sandboxes). An audit screenshot is saved to `out/auto/`.
- **Full audit log** — every action is appended to the `Event` table as `auto_apply_step`.

```bash
npx playwright install chromium    # once
npm run auto -- --url http://localhost:3000/mock/hackathon-form.html [--application <id>] [--submit] [--headed]
```

## Models

Tiered per the APEX doctrine — `claude-haiku-4-5` for extraction, `claude-opus-4-8` for
tailoring (override with `APEX_EXTRACT_MODEL` / `APEX_TAILOR_MODEL`). When
`ANTHROPIC_API_KEY` is absent, APEX falls back to **Gemini** via `GEMINI_API_KEY`
(`gemini-flash-latest` by default; override with `APEX_GEMINI_EXTRACT_MODEL` /
`APEX_GEMINI_TAILOR_MODEL`).

Tailored output is protected by a **one-page guard**: the compiled PDF's page count is
checked, an overflow triggers one repair pass with concrete bullet-length feedback, and a
second overflow falls back to canonical wording (never ships a 2-page résumé).

## Productization (P4)

- **Auth** — single-operator passcode. Set `APEX_PASSCODE` and a separate, random
  `APEX_SESSION_SECRET` (at least 32 characters); every route is gated except the login flow and
  the public `/feed.json` (ODYSSEY contract). For deliberately open local development only, set
  `APEX_DEV_NO_AUTH=true`; missing production auth configuration fails closed.
  Programmatic clients (extension, ODYSSEY) can send the passcode as an `x-apex-key` header
  instead of the cookie. Implemented as Next 16's `proxy.ts` (the renamed middleware).
- **Credential vault** — `APEX_ENCRYPTION_KEY` enables an AES-256-GCM at-rest store for
  **sandbox** auto-mode secrets only (the vault refuses non-allowlisted hosts). Secrets are
  write-only: the API stores and lists metadata but never returns plaintext.
- **Billing** — a Stripe-shaped scaffold, feature-flagged **off** (`APEX_BILLING_ENABLED`);
  `POST /api/billing/checkout` returns 501 until wired.

## Deploy

Single Docker image — **Next.js standalone + TinyTeX** (Vercel serverless can't run pdflatex).
`next.config.ts` sets `output: "standalone"`; the `Dockerfile` installs TinyTeX and the exact
LaTeX packages the résumé template needs.

```bash
docker build -t apex .
docker run -p 3000:3000 \
  -e DATABASE_URL=postgresql://… \
  -e GEMINI_API_KEY=…  \                 # or ANTHROPIC_API_KEY (preferred)
  -e APEX_PASSCODE=…   -e APEX_SESSION_SECRET=… -e APEX_ENCRYPTION_KEY=… \
  apex
```

Run `npx prisma migrate deploy` against the target database once (e.g. as a release step).

- **Fly.io** — `fly launch` (detects the Dockerfile), attach Fly Postgres or a Supabase
  `DATABASE_URL`, set secrets with `fly secrets set`. Bump the machine to ≥1GB (TinyTeX +
  pdflatex).
- **Railway / Render** — new service from this repo, Docker build, add a Postgres plugin (or
  Supabase URL), set the env vars above. Render: use a Web Service with a persistent disk if
  you want to cache the TeX tree.

Auto mode (Playwright) is an **operator-run sandbox CLI**, deliberately not baked into the web
image — run it from a trusted environment, never in production.

**Human Review (external/irreversible — queued, not auto-done):** create the Supabase project
(prod `DATABASE_URL`), pick a host + domain, and run the first real deploy. See
`../BUILD_STATE.md`.
