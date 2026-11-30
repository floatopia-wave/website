import type { APIRoute } from "astro";
import { json } from "@/lib/http.server";
import { listCoupons, saveCoupon } from "@/lib/staff-api.server";
import { isDate, readJson, requireStaff, respond, str } from "@/lib/staff-guard.server";
import { isCouponCode, normalizeCouponCode } from "@/lib/booking-rules";
import type { CouponInput } from "@/lib/staff-types";

export const prerender = false;

const ownerOnly = () => json({ ok: false, error: "Owner access required.", code: "forbidden" }, 403);

export const GET: APIRoute = async ({ request }) => {
  const g = requireStaff(request);
  if (!g.ok) return g.response;
  if (g.session.role !== "Owner") return ownerOnly();
  return respond(request, await listCoupons(g.session));
};

/** Owner only (checked again by the backend): create a coupon, or edit / disable one. */
export const POST: APIRoute = async ({ request }) => {
  const g = requireStaff(request);
  if (!g.ok) return g.response;
  if (g.session.role !== "Owner") return ownerOnly();
  const b = await readJson(request, 10_000);
  if (!b) return json({ ok: false, error: "Invalid request." }, 400);
  const code = normalizeCouponCode(str(b.code, 40) ?? "");
  if (!isCouponCode(code)) return json({ ok: false, error: "Use 3 to 20 letters, numbers or dashes for the code." }, 400);
  if (b.type !== "percent" && b.type !== "fixed") return json({ ok: false, error: "Choose percent off or peso off." }, 400);
  const value = Number(b.value);
  if (!Number.isInteger(value) || value < 1 || (b.type === "percent" && value > 100) || value > 1_000_000)
    return json({ ok: false, error: b.type === "percent" ? "Percent off must be a whole number from 1 to 100." : "Peso off must be a whole number of pesos." }, 400);
  const raw = Array.isArray(b.ranges) ? b.ranges : [];
  if (!raw.length) return json({ ok: false, error: "Add at least one date range." }, 400);
  if (raw.length > 30) return json({ ok: false, error: "Use at most 30 date ranges." }, 400);
  const ranges: CouponInput["ranges"] = [];
  for (const [i, r] of raw.entries()) {
    const x = r as { from?: unknown; to?: unknown };
    const to = x.to === "" || x.to == null ? x.from : x.to;
    if (!isDate(x.from) || !isDate(to)) return json({ ok: false, error: `Please check the dates in range ${i + 1}.` }, 400);
    if (to < x.from) return json({ ok: false, error: `Range ${i + 1} ends before it starts.` }, 400);
    ranges.push({ from: x.from, to });
  }
  const coupon: CouponInput = { isNew: b.isNew === true, code, type: b.type, value, ranges, active: b.active !== false, note: str(b.note, 120)?.trim() ?? "" };
  return respond(request, await saveCoupon(g.session, coupon));
};
