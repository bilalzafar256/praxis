import { getIronSession } from "iron-session";
import { NextResponse, type NextRequest } from "next/server";

import { sessionOptions, type SessionData } from "@/lib/auth/session-config";

/**
 * Next.js 16 "proxy" (formerly middleware). Runs on the Edge runtime, so it
 * stays free of Node-only modules (no AsyncLocalStorage, no logger). Two jobs:
 *  1. Mint a request id and forward it on `x-request-id` so Node route handlers
 *     can enter the AsyncLocalStorage context and stitch logs together.
 *  2. Gate protected routes — unauthenticated traffic is redirected to /login.
 */

// Routes reachable without a session.
const PUBLIC_PATHS = ["/login", "/privacy"];

export default async function proxy(req: NextRequest) {
  const requestId = req.headers.get("x-request-id") ?? crypto.randomUUID();

  const forwardedHeaders = new Headers(req.headers);
  forwardedHeaders.set("x-request-id", requestId);

  const res = NextResponse.next({ request: { headers: forwardedHeaders } });
  res.headers.set("x-request-id", requestId);

  const { pathname } = req.nextUrl;

  // API routes self-guard; just propagate the request id to them.
  if (pathname.startsWith("/api")) {
    return res;
  }

  const session = await getIronSession<SessionData>(req, res, sessionOptions);
  const isAuthenticated = Boolean(session.userId);
  const isPublic = PUBLIC_PATHS.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );

  if (!isAuthenticated && !isPublic) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    const redirect = NextResponse.redirect(url);
    redirect.headers.set("x-request-id", requestId);
    return redirect;
  }

  // Bounce already-authenticated users off the login page (but not /privacy).
  if (isAuthenticated && pathname === "/login") {
    const url = req.nextUrl.clone();
    url.pathname = "/dashboard";
    const redirect = NextResponse.redirect(url);
    redirect.headers.set("x-request-id", requestId);
    return redirect;
  }

  return res;
}

export const config = {
  // Everything except Next internals and static files.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};
