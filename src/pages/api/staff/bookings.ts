import type { APIRoute } from "astro";
import { json } from "@/lib/http.server";
import { listBookings, updateBooking } from "@/lib/staff-api.server";
import { isRef, readJson, requireStaff, respond, str } from "@/lib/staff-guard.server";
import type { BookingUpdate } from "@/lib/staff-types";

export const prerender = false;

export const GET: APIRoute = async ({ request }) => {
  const g = requireStaff(request);
  if (!g.ok) return g.response;
  return respond(request, await listBookings(g.session));
};

/** Status / payment status / notes. The backend applies it under a lock, only if the status is still expectedStatus. */
export const POST: APIRoute = async ({ request }) => {
  const g = requireStaff(request);
  if (!g.ok) return g.response;
  const b = await readJson(request, 10_000);
  if (!b || !isRef(b.reference) || typeof b.expectedStatus !== "string") return json({ ok: false, error: "Invalid request." }, 400);
  const u: BookingUpdate = { reference: b.reference, expectedStatus: b.expectedStatus.slice(0, 60) };
  const status = str(b.status, 60), payment = str(b.paymentStatus, 60), notes = str(b.notes, 2000);
  if (status !== undefined) u.status = status;
  if (payment !== undefined) u.paymentStatus = payment;
  if (notes !== undefined) u.notes = notes;
  return respond(request, await updateBooking(g.session, u));
};
