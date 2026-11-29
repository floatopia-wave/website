// Checks every /api/staff/* request on the server before anything reaches the Apps Script.
import { json, sameOrigin } from "@/lib/http.server";
import { clearCookieHeader, isSecure, readCookie, readSession, type Session } from "@/lib/staff-session.server";
import type { ApiResult } from "@/lib/staff-api.server";

/**
 * Valid signed session, same-origin request, and the X-Staff header (a custom header that a form or
 * link on another site can't add, so it blocks cross-site request forgery along with SameSite=Strict).
 */
export function requireStaff(request: Request, opts: { allowMustChange?: boolean } = {}): { ok: true; session: Session } | { ok: false; response: Response } {
  if (!sameOrigin(request) || request.headers.get("x-staff") !== "1") {
    return { ok: false, response: json({ ok: false, error: "Forbidden." }, 403) };
  }
  const session = readSession(readCookie(request));
  if (!session) {
    return { ok: false, response: json({ ok: false, error: "Please sign in.", code: "unauthorized" }, 401, { "Set-Cookie": clearCookieHeader(isSecure(request)) }) };
  }
  if (session.mustChange && !opts.allowMustChange) {
    return { ok: false, response: json({ ok: false, error: "Please set a new password first.", code: "must_change" }, 403) };
  }
  return { ok: true, session };
}

/** Turns a backend result into a response; a revoked session also clears the cookie. */
export function respond<T>(request: Request, r: ApiResult<T>): Response {
  if (r.ok) return json({ ok: true, ...(r.data as object) });
  const extra: Record<string, string> = r.code === "unauthorized" ? { "Set-Cookie": clearCookieHeader(isSecure(request)) } : {};
  const booking = r.code === "conflict" && r.data && typeof r.data === "object" ? (r.data as { booking?: unknown }).booking : undefined;
  const d = r.code === "date_full" && r.data && typeof r.data === "object" ? (r.data as { taken?: unknown; cottages?: unknown }) : undefined;
  const full = d && typeof d.taken === "number" && typeof d.cottages === "number" ? { taken: d.taken, cottages: d.cottages } : {};
  return json({ ok: false, error: r.error, code: r.code, ...(booking ? { booking } : {}), ...full }, r.status, extra);
}

export async function readJson(request: Request, maxBytes = 20_000): Promise<Record<string, unknown> | null> {
  const text = await request.text();
  if (text.length > maxBytes) return null;
  try {
    const v = JSON.parse(text);
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : undefined);
export const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
export const isRef = (v: unknown): v is string => typeof v === "string" && /^FWW-[A-Z0-9-]{4,30}$/.test(v);
