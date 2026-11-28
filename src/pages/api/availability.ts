import type { APIRoute } from "astro";
import { getAvailability } from "@/lib/apps-script.server";
import { json, rateLimited, clientIp } from "@/lib/http.server";

export const prerender = false;

/** Public: date → number of cottages taken. No names or contact details. */
export const GET: APIRoute = async ({ request, clientAddress }) => {
  if (rateLimited(`av:${clientIp(request, clientAddress)}`, 60, 60_000)) return json({ ok: false, error: "Too many requests. Please wait a moment." }, 429);
  const r = await getAvailability();
  if (!r.ok) return json({ ok: false, error: "We couldn't load availability right now. Please try again in a moment." }, 503);
  return json({ ok: true, ...r.data, fetchedAt: new Date().toISOString() }, 200, { "Cache-Control": "no-store" });
};
