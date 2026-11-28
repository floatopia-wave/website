import type { APIRoute } from "astro";
import { json, rateLimited, clientIp } from "@/lib/http.server";
import { changePassword } from "@/lib/staff-api.server";
import { cookieHeader, createSession, isSecure } from "@/lib/staff-session.server";
import { readJson, requireStaff, respond, str } from "@/lib/staff-guard.server";

export const prerender = false;

/** Change password (also used for the forced change after a temporary password). Issues a fresh session. */
export const POST: APIRoute = async ({ request, clientAddress }) => {
  const g = requireStaff(request, { allowMustChange: true });
  if (!g.ok) return g.response;
  if (rateLimited(`stpw:${clientIp(request, clientAddress)}`, 10, 10 * 60_000)) return json({ ok: false, error: "Too many attempts. Please wait a few minutes." }, 429);
  const body = await readJson(request, 2000);
  const currentPassword = str(body?.currentPassword, 200) ?? "";
  const newPassword = str(body?.newPassword, 200) ?? "";
  if (!currentPassword || !newPassword) return json({ ok: false, error: "Fill in both passwords." }, 400);
  const r = await changePassword(g.session, currentPassword, newPassword);
  if (!r.ok) return respond(request, r);
  const token = createSession(r.data.user, r.data.session);
  if (!token) return json({ ok: false, error: "Staff sign-in is not set up." }, 503);
  return json({ ok: true, user: r.data.user }, 200, { "Set-Cookie": cookieHeader(token, isSecure(request)) });
};
