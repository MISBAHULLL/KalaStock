import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIE_NAME = "ks_session";

const PROTECTED_PREFIXES: readonly string[] = [
  "/dashboard",
  "/inventory",
  "/purchasing",
  "/recipes",
  "/production",
  "/sales",
  "/reports",
  "/imports",
  "/reconciliation",
  "/catalog",
  "/anomalies",
  "/team",
  "/settings",
  "/onboarding",
];

function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

/**
 * Edge/server route guard: prevents unauthenticated visitors from opening
 * workspace pages directly from bookmarks or typed URLs before session login.
 * Authoritative session & tenant verification remains enforced on NestJS API.
 */
export function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (!isProtectedPath(pathname)) {
    return NextResponse.next();
  }

  const sessionToken = request.cookies.get(SESSION_COOKIE_NAME)?.value?.trim();
  if (!sessionToken) {
    const loginUrl = new URL("/login", request.url);
    const nextPath = `${pathname}${search}`;
    loginUrl.searchParams.set("next", nextPath);
    loginUrl.searchParams.set("reason", "auth_required");
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/inventory/:path*",
    "/purchasing/:path*",
    "/recipes/:path*",
    "/production/:path*",
    "/sales/:path*",
    "/reports/:path*",
    "/imports/:path*",
    "/reconciliation/:path*",
    "/catalog/:path*",
    "/anomalies/:path*",
    "/team/:path*",
    "/settings/:path*",
    "/onboarding/:path*",
  ],
};
