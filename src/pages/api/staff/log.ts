import type { APIRoute } from "astro";
import { json } from "@/lib/http.server";
import { activityLog } from "@/lib/staff-api.server";
import { requireStaff, respond } from "@/lib/staff-guard.server";

export const prerender = false;

export const GET: APIRoute = async ({ request }) => {
  const g = requireStaff(request);
  if (!g.ok) return g.response;
  if (g.session.role !== "Owner") return json({ ok: false, error: "Owner access required.", code: "forbidden" }, 403);
  return respond(request, await activityLog(g.session));
};
