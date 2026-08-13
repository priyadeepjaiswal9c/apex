# APEX — Autonomous Career Agent

APEX turns a job, internship, or hackathon posting into a tailored, trackable application workflow. It preserves an ATS-safe LaTeX résumé, proposes evidence-backed edits, compiles the final PDF, and keeps a human in control of every external submission.

> **Problem:** application work is fragmented across discovery, résumé editing, form filling, and tracking.  
> **Approach:** one verified career profile powers every step, with adapters around a shared résumé and application spine.

## What APEX does

- Extracts structured requirements from pasted opportunity descriptions.
- Tailors résumé bullets through constrained patches instead of regenerating the document.
- Rejects invented skills and falls back safely when a one-page résumé overflows.
- Tracks applications, stages, notes, résumé versions, and outcomes.
- Provides a review-first Chrome extension that fills fields but never submits.
- Supports an allowlist-gated Playwright sandbox for autonomous testing.
- Publishes a public JSON résumé feed consumed by ODYSSEY.

## System design

```text
Opportunity → structured extraction → guarded résumé patch → LaTeX/PDF
     │                                                    │
     └──────── application tracker + event log ──────────┘
                              │
                 review-first browser assistant
```

The model can propose wording and field mappings; deterministic validators protect identity, structure, truthfulness, page count, and submission boundaries.

## Repository map

| Path | Purpose |
|---|---|
| [`apex/`](apex/) | Next.js application, APIs, Prisma data layer, résumé engine, and sandbox runner |
| [`apex-extension/`](apex-extension/) | Chrome extension for assisted form filling |
| [`apex/README.md`](apex/README.md) | Full setup, architecture, API, safety, and deployment guide |
| [`BUILD_STATE.md`](BUILD_STATE.md) | Implementation status and verification notes |

## Quick start

Requirements: Node.js 20+, PostgreSQL, and a LaTeX distribution with `pdflatex`.

```bash
cd apex
npm install
npx prisma migrate dev
npm run dev
```

Set `DATABASE_URL`; add `ANTHROPIC_API_KEY` or `GEMINI_API_KEY` for extraction and tailoring. Without a model key, the rest of the product remains usable and the model-backed routes fail clearly.

```bash
npm test
npm run typecheck
npm run render
```

See the [complete application guide](apex/README.md) for environment variables, API routes, Docker deployment, the extension, and sandboxed auto mode.

## Safety principles

- **Truth before fluency:** unknown answers remain empty; résumé edits must be grounded in the canonical profile.
- **Review before submission:** the extension fills and highlights fields but does not click submit.
- **Sandbox before autonomy:** automated submission is limited to explicit test targets and defaults to dry-run.
- **Auditable by design:** important actions are written to an event log.

## Author and acknowledgements

**Priyadeep Jaiswal** — product design, architecture, implementation, and testing · [@priyadeepjaiswal9c](https://github.com/priyadeepjaiswal9c)

Claude was used as an AI development assistant during parts of the build. Product decisions, integration, verification, and repository ownership remain Priyadeep's. Runtime model integrations are documented separately in [`apex/README.md`](apex/README.md).

