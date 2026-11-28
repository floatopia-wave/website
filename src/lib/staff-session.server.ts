// Staff session cookie: a small payload signed with HMAC-SHA256 (STAFF_SESSION_SECRET).
// HttpOnly + SameSite=Strict, so page scripts can't read it and other sites can't send it.
// The cookie is only a convenience: the Apps Script re-checks the Staff tab (and the session
// version, which changes with every password change) on every single call.
import { createHmac, timingSafeEqual } from "node:crypto";
import { STAFF_SESSION_SECRET, BOOKING_MODE } from "astro:env/server";
import type { StaffRole, StaffUser } from "@/lib/staff-types";

export const COOKIE = "fw_staff";
export const SESSION_HOURS = 12;

export type Session = { email: string; name: string; role: StaffRole; mustChange: boolean; sv: string; exp: number };

const b64 = (s: string | Buffer) => Buffer.from(s).toString("base64url");

function secret(): string | null {
  const s = STAFF_SESSION_SECRET ?? "";
  if (s.length >= 32) return s;
  // Mock mode has only sample data and demo logins, so a built-in key is harmless there.
  // Dry-run and live never fall back: without the secret, staff sign-in stays off.
  return BOOKING_MODE === "mock" ? "mock-mode-only-not-a-secret-floatopia-demo" : null;
}
export const sessionConfigured = () => secret() !== null;

function sign(data: string, key: string) {
  return createHmac("sha256", key).update(data).digest("base64url");
}

export function createSession(user: StaffUser, sv: string, now = Date.now()): string | null {
  const key = secret();
  if (!key) return null;
  const s: Session = { email: user.email, name: user.name, role: user.role, mustChange: user.mustChange, sv, exp: now + SESSION_HOURS * 3600e3 };
  const body = b64(JSON.stringify(s));
  return `${body}.${sign(body, key)}`;
}

export function readSession(token: string | undefined, now = Date.now()): Session | null {
  const key = secret();
  if (!key || !token || token.length > 2000) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const want = Buffer.from(sign(body, key));
  const got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    const s = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Session;
    if (typeof s.exp !== "number" || s.exp < now || typeof s.email !== "string" || typeof s.sv !== "string") return null;
    return s;
  } catch {
    return null;
  }
}

export function cookieHeader(value: string, secure: boolean, maxAgeSeconds = SESSION_HOURS * 3600) {
  return [`${COOKIE}=${value}`, "Path=/", "HttpOnly", "SameSite=Strict", `Max-Age=${maxAgeSeconds}`, secure ? "Secure" : ""].filter(Boolean).join("; ");
}
export const clearCookieHeader = (secure: boolean) => cookieHeader("", secure, 0);

export function readCookie(req: Request): string | undefined {
  const raw = req.headers.get("cookie") ?? "";
  for (const part of raw.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === COOKIE) return v.join("=");
  }
  return undefined;
}

export const isSecure = (req: Request) => new URL(req.url).protocol === "https:";
