// Single-credential login, same scheme as kiln-intelligence-dashboard: email + password from env,
// signed JWT session in an httpOnly cookie. Off by default; with AUTH_REQUIRED=1 it fails closed
// (credentials missing → nobody gets in).
import { SignJWT, jwtVerify } from "jose";

export const AUTH_COOKIE = "kiln_reco_auth";
const EXPIRY_S = 60 * 60 * 8;
export const SESSION_MAX_AGE = EXPIRY_S;

/** The login is off unless AUTH_REQUIRED=1 (then JWT_SECRET, AUTH_EMAIL and AUTH_PASSWORD must be set). */
export const authRequired = () => process.env.AUTH_REQUIRED === "1";

const secret = () => (process.env.JWT_SECRET ? new TextEncoder().encode(process.env.JWT_SECRET) : null);

export function authConfigured(): boolean {
  return !!(process.env.JWT_SECRET && process.env.AUTH_EMAIL && process.env.AUTH_PASSWORD);
}

/** Constant-time string compare, so the check does not leak how much of the password matched. */
function same(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let d = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) d |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return d === 0;
}

export function validCredentials(email: string, password: string): boolean {
  if (!authConfigured()) return false;
  return same(email.trim().toLowerCase(), process.env.AUTH_EMAIL!.trim().toLowerCase()) && same(password, process.env.AUTH_PASSWORD!);
}

export async function signSession(email: string): Promise<string | null> {
  const s = secret(); if (!s) return null;
  return new SignJWT({ email }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime(`${EXPIRY_S}s`).sign(s);
}

export async function verifySession(token: string | undefined): Promise<boolean> {
  const s = secret(); if (!s || !token) return false;
  try { const { payload } = await jwtVerify(token, s); return typeof payload.email === "string"; } catch { return false; }
}
