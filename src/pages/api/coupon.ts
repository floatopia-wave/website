import type { APIRoute } from "astro";
import { checkCoupon } from "@/lib/apps-script.server";
import { json, rateLimited, clientIp, sameOrigin } from "@/lib/http.server";

export const prerender = false;

/** Public: { code, date } → the discount for that booking date, or why the code doesn't apply. */
export const POST: APIRoute = async ({ request, clientAddress }) => {
  if (!sameOrigin(request)) return json({ ok: false, error: "Forbidden." }, 403);
  // Low limit so codes can't be guessed by trying many in a row.
  if (rateLimited(`cp:${clientIp(request, clientAddress)}`, 12, 10 * 60_000)) return json({ ok: false, error: "Too many tries. Please wait a few minutes." }, 429);
  let b: { code?: unknown; date?: unknown };
  try {
    const text = await request.text();
    if (text.length > 500) return json({ ok: false, error: "Invalid request." }, 400);
    b = JSON.parse(text);
  } catch {
    return json({ ok: false, error: "Invalid request." }, 400);
  }
  const date = typeof b?.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.date) ? b.date : "";
  if (!date) return json({ ok: false, error: "Please pick your date first." }, 400);
  const r = await checkCoupon(typeof b.code === "string" ? b.code.slice(0, 40) : "", date);
  if (!r.ok) return json({ ok: false, error: r.error }, r.unavailable ? 503 : 200);
  return json({ ok: true, coupon: r.coupon });
};
