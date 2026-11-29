import type { APIRoute } from "astro";
import { json } from "@/lib/http.server";
import { addBooking } from "@/lib/staff-api.server";
import { isDate, readJson, requireStaff, respond, str } from "@/lib/staff-guard.server";
import type { ManualBooking } from "@/lib/staff-types";

export const prerender = false;

/**
 * A phone / Messenger / walk-in booking typed in on the staff page. Any signed-in staff member can add one.
 * The backend works out the price from the sheet, checks the date under its lock and refuses a full date
 * unless allowOverbook is true.
 */
export const POST: APIRoute = async ({ request }) => {
  const g = requireStaff(request);
  if (!g.ok) return g.response;
  const b = await readJson(request, 10_000);
  if (!b || !isDate(b.date)) return json({ ok: false, error: "Please choose a valid date." }, 400);
  const submissionId = str(b.submissionId, 64);
  if (!submissionId || !/^[A-Za-z0-9-]{8,64}$/.test(submissionId)) return json({ ok: false, error: "Invalid request. Please reload the page." }, 400);
  const guests = Number(b.guests);
  if (!Number.isInteger(guests) || guests < 1 || guests > 200) return json({ ok: false, error: "Please enter the number of guests." }, 400);
  const amountPaid = b.amountPaid === undefined || b.amountPaid === null || b.amountPaid === "" ? 0 : Number(b.amountPaid);
  if (!Number.isFinite(amountPaid) || amountPaid < 0) return json({ ok: false, error: "Please check the downpayment." }, 400);
  const rentals = Array.isArray(b.rentals)
    ? b.rentals.slice(0, 20).flatMap((r) => {
        const x = r as { id?: unknown; qty?: unknown };
        const qty = Number(x.qty);
        return typeof x.id === "string" && Number.isInteger(qty) && qty > 0 ? [{ id: x.id.slice(0, 40), qty }] : [];
      })
    : [];
  const m: ManualBooking = {
    submissionId,
    date: b.date,
    name: str(b.name, 80) ?? "",
    mobile: str(b.mobile, 20) ?? "",
    facebook: str(b.facebook, 300) ?? "",
    guests,
    rentals,
    source: str(b.source, 20) ?? "",
    amountPaid,
    paymentMethod: str(b.paymentMethod, 40) ?? "",
    paymentReference: str(b.paymentReference, 60) ?? "",
    notes: str(b.notes, 2000) ?? "",
    allowOverbook: b.allowOverbook === true,
  };
  return respond(request, await addBooking(g.session, m));
};
