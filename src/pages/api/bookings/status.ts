import type { APIRoute } from "astro";
import { getSubmissionStatus } from "@/lib/apps-script.server";
import { json, rateLimited, clientIp } from "@/lib/http.server";

export const prerender = false;

/** Lets the booking page recover after a timeout: "did submission X save?" */
export const GET: APIRoute = async ({ url, request, clientAddress }) => {
  const id = url.searchParams.get("id") ?? "";
  if (!/^[a-zA-Z0-9-]{8,64}$/.test(id)) return json({ ok: false, error: "Invalid id." }, 400);
  if (rateLimited(`st:${clientIp(request, clientAddress)}`, 30, 60_000)) return json({ ok: false, error: "Too many requests." }, 429);
  return json({ ok: true, ...(await getSubmissionStatus(id)) });
};
