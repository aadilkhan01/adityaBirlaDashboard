import { NextResponse } from "next/server";
import { AUTH_COOKIE, SESSION_MAX_AGE, authConfigured, signSession, validCredentials } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!authConfigured()) return NextResponse.json({ error: "Login is not configured on this server" }, { status: 503 });
  let body: { email?: string; password?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Invalid request" }, { status: 400 }); }
  const email = (body.email ?? "").trim();
  if (!validCredentials(email, body.password ?? "")) return NextResponse.json({ error: "Wrong email or password" }, { status: 401 });
  const token = await signSession(email);
  if (!token) return NextResponse.json({ error: "Could not start a session" }, { status: 500 });
  const res = NextResponse.json({ ok: true });
  res.cookies.set(AUTH_COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production" && !process.env.AUTH_INSECURE_COOKIE, sameSite: "lax", path: "/", maxAge: SESSION_MAX_AGE });
  return res;
}
