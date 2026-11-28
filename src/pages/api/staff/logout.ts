import type { APIRoute } from "astro";
import { json, sameOrigin } from "@/lib/http.server";
import { clearCookieHeader, isSecure } from "@/lib/staff-session.server";

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  if (!sameOrigin(request)) return json({ ok: false, error: "Forbidden." }, 403);
  return json({ ok: true }, 200, { "Set-Cookie": clearCookieHeader(isSecure(request)) });
};
