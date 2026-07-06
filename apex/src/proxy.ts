import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { isAuthorized } from "@/lib/auth";

/**
 * Auth gate (P4). Next 16 renamed `middleware` → `proxy`. When APEX_PASSCODE is
 * set, every route is gated except the login flow and the public ODYSSEY feed
 * (which is public by contract). When unset (dev), everything passes.
 */

// Public by contract or necessity — never gated.
// /api/health is public so the host's load-balancer probe can reach it.
const PUBLIC_PREFIXES = ["/login", "/api/auth", "/feed.json", "/api/health"];

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (PUBLIC_PREFIXES.some((p) => pathname === p || pathname.startsWith(p + "/"))) {
    return NextResponse.next();
  }

  if (await isAuthorized(request)) {
    return NextResponse.next();
  }

  // Unauthorized: JSON 401 for APIs, redirect to /login for pages.
  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.searchParams.set("next", pathname);
  return NextResponse.redirect(url);
}

export const config = {
  // Run on everything except Next internals and static assets.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.svg$).*)"],
};
