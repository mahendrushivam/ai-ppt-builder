import { type NextRequest, NextResponse } from "next/server";

/*
 * Sends visitors without a session cookie to the sign-in page, remembering where they were going.
 * This is only the fast, optimistic check: the signed-in layout and every API route validate the
 * session against the database. Kept free of app imports, as Next.js recommends for proxy.
 */

/** Same name as SESSION_COOKIE in services/auth/sessions.ts. */
const SESSION_COOKIE = "session";

export function proxy(request: NextRequest) {
  if (request.cookies.has(SESSION_COOKIE)) return NextResponse.next();

  const { pathname, search } = request.nextUrl;
  const url = request.nextUrl.clone();
  url.pathname = "/sign-in";
  url.search = pathname === "/" && !search ? "" : `?next=${encodeURIComponent(pathname + search)}`;
  return NextResponse.redirect(url);
}

export const config = {
  // Pages only: API routes answer 401 themselves, and sign-in and static files stay public.
  // `print/` checks a session or a print token itself (the PDF worker has no session cookie).
  matcher: ["/((?!api/|_next/static|_next/image|sign-in|print/|icon.svg|favicon.ico).*)"],
};
