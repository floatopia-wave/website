import type { APIRoute } from "astro";
import { json } from "@/lib/http.server";
import { blockDate, calendar, unblockDate } from "@/lib/staff-api.server";
import { isDate, readJson, requireStaff, respond, str } from "@/lib/staff-guard.server";

export const prerender = false;

export const GET: APIRoute = async ({ request }) => {
  const g = requireStaff(request);
  if (!g.ok) return g.response;
  return respond(request, await calendar(g.session));
};

/** Owner only (checked again by the backend): { op: "block", date, cottages?, reason? } or { op: "unblock", date }. */
export const POST: APIRoute = async ({ request }) => {
  const g = requireStaff(request);
  if (!g.ok) return g.response;
  if (g.session.role !== "Owner") return json({ ok: false, error: "Owner access required.", code: "forbidden" }, 403);
  const b = await readJson(request, 2000);
  if (!b || !isDate(b.date)) return json({ ok: false, error: "Please choose a valid date." }, 400);
  if (b.op === "unblock") return respond(request, await unblockDate(g.session, b.date));
  if (b.op !== "block") return json({ ok: false, error: "Invalid request." }, 400);
  const cottages = b.cottages === null || b.cottages === undefined || b.cottages === "" ? null : Number(b.cottages);
  if (cottages !== null && !(Number.isInteger(cottages) && cottages >= 1 && cottages <= 10)) return json({ ok: false, error: "Invalid number of cottages." }, 400);
  return respond(request, await blockDate(g.session, b.date, cottages, str(b.reason, 120) ?? ""));
};
