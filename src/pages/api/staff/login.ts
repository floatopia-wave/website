import type { APIRoute } from "astro";
import { json, rateLimited, clientIp, sameOrigin } from "@/lib/http.server";
import { login } from "@/lib/staff-api.server";
import { cookieHeader, createSession, isSecure, sessionConfigured } from "@/lib/staff-session.server";
import { readJson, str } from "@/lib/staff-guard.server";

export const prerender = false;

/** Email + password → signed session cookie. The password is checked by the Apps Script, never stored here. */
export const POST: APIRoute = async ({ request, clientAddress }) => {
  if (!sameOrigin(request) || request.headers.get("x-staff") !== "1") return json({ ok: false, error: "Forbidden." }, 403);
  if (!sessionConfigured()) return json({ ok: false, error: "Staff sign-in is not set up yet (STAFF_SESSION_SECRET is missing)." }, 503);
  if (rateLimited(`stlogin:${clientIp(request, clientAddress)}`, 10, 10 * 60_000)) {
    return json({ ok: false, error: "Too many sign-in attempts. Please wait a few minutes." }, 429);
  }
  const body = await readJson(request, 2000);
  const email = str(body?.email, 200)?.trim() ?? "";
  const password = str(body?.password, 200) ?? "";
  if (!email || !password) return json({ ok: false, error: "Enter your email and password." }, 400);
  const r = await login(email, password);
  if (!r.ok) return json({ ok: false, error: r.error, code: r.code }, r.status === 503 ? 503 : r.status === 429 ? 429 : 401);
  const token = createSession(r.data.user, r.data.session);
  if (!token) return json({ ok: false, error: "Staff sign-in is not set up yet." }, 503);
  return json({ ok: true, user: r.data.user }, 200, { "Set-Cookie": cookieHeader(token, isSecure(request)) });
};
