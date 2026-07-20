# APEX web app — Next.js standalone + TinyTeX (pdflatex) for résumé rendering.
# Deploy target: any Docker host (Fly.io / Railway / Render). Vercel can't run
# pdflatex, so the résumé compile leg needs this image.
#
# Note: auto mode (Playwright) is an operator-run sandbox CLI, not part of the
# web image — run `npm run auto` from a trusted environment, never in prod.

# ---- builder ----------------------------------------------------------------
FROM node:20-bookworm-slim AS builder
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY prisma ./prisma
COPY prisma.config.ts ./
RUN npx prisma generate

COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

# ---- runtime ----------------------------------------------------------------
FROM node:20-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000

# TinyTeX + the exact packages the résumé template needs (fontawesome5, etc.).
RUN apt-get update \
  && apt-get install -y --no-install-recommends wget perl fontconfig ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && wget -qO- "https://yihui.org/tinytex/install-bin-unix.sh" | sh
ENV PATH="/root/.TinyTeX/bin/x86_64-linux:${PATH}"
ENV PDFLATEX_PATH="/root/.TinyTeX/bin/x86_64-linux/pdflatex"
RUN tlmgr install \
      fontawesome5 marvosym titlesec enumitem fancyhdr tabularx multicol \
      babel-english lm fullpage latexsym verbatim hyperref xcolor \
  && fmtutil-sys --all >/dev/null 2>&1 \
  && kpsewhich fontawesome5.sty >/dev/null

# Next standalone output: minimal server + traced deps.
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public
# Prisma generated client (external to the trace) + engine.
COPY --from=builder /app/src/generated ./src/generated

EXPOSE 3000
# DATABASE_URL, ANTHROPIC_API_KEY/GEMINI_API_KEY, APEX_PASSCODE, APEX_ENCRYPTION_KEY
# are provided at runtime by the host.
CMD ["node", "server.js"]
