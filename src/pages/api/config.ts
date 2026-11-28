import type { APIRoute } from "astro";
import { getConfig, isTestMode } from "@/lib/apps-script.server";
import { json } from "@/lib/http.server";

export const prerender = false;

/** Public booking rules: rates, guest rules, deposit, rental prices, payment accounts. */
export const GET: APIRoute = async () => {
  const config = await getConfig();
  return json({ ok: true, config, testMode: isTestMode() }, 200, { "Cache-Control": "public, max-age=60" });
};
