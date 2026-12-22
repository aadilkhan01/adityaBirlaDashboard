import { NextResponse, type NextRequest } from "next/server";
import { AUTH_COOKIE, authRequired, verifySession } from "@/lib/auth";

const OPEN = new Set(["/login", "/api/auth/login", "/api/auth/logout"]);

/** With AUTH_REQUIRED=1 every page and API call needs a valid session; pages redirect to /login, APIs answer 401. */
export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (!authRequired() || OPEN.has(pathname)) return NextResponse.next();
  if (await verifySession(req.cookies.get(AUTH_COOKIE)?.value)) return NextResponse.next();
  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Unauthorized", cycles: [] }, { status: 401 });
  const url = req.nextUrl.clone();
  url.pathname = "/login"; url.search = `?next=${encodeURIComponent(pathname + search)}`;
  return NextResponse.redirect(url);
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:webp|png|svg|ico)$).*)"] };
