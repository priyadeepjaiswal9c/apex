import { prisma } from "@/lib/db";

/**
 * Liveness + readiness probe for the host (Fly/Railway/Render). Public by
 * necessity — see proxy.ts. Pings the DB so an unreachable Postgres surfaces as
 * 503 (host marks the machine unhealthy) rather than a silent half-up app.
 */
export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return Response.json(
      { ok: true, db: "up" },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    console.error("health check database failure", err);
    return Response.json(
      { ok: false, db: "down", error: "Database unavailable" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
