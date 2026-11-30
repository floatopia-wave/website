import type { APIRoute } from "astro";
import { checkCoupon, getAvailability, getConfig, submitBooking, isTestMode } from "@/lib/apps-script.server";
import { json, rateLimited, clientIp, sameOrigin } from "@/lib/http.server";
import {
  cleanSelection, hasErrors, manilaToday, normalizeMobile, quote, validateDetails, validatePayment,
  type AppliedCoupon, type RentalSelection,
} from "@/lib/booking-rules";
import { proofUpload } from "@/config/payment";

export const prerender = false;

const MAX_BODY = 4_400_000; // stays under the host's 4.5 MB request limit

type Body = {
  submissionId: string;
  details: { name: string; mobile: string; email: string; facebook: string; guests: number; date: string };
  rentals: RentalSelection;
  payment: { method: string; amount: number; reference: string; paymentDate: string };
  file: { name: string; type: string; size: number; base64: string };
  /** Coupon code the customer applied, checked again here and by the backend. */
  couponCode?: string;
  /** Total the customer saw. Must match the server's own calculation. */
  expectedTotal: number;
  website?: string; // honeypot
  utm?: Record<string, string>;
};

export const POST: APIRoute = async ({ request, clientAddress }) => {
  if (!sameOrigin(request)) return json({ ok: false, error: "Forbidden." }, 403);
  if (rateLimited(`bk:${clientIp(request, clientAddress)}`, 6, 10 * 60_000))
    return json({ ok: false, error: "Too many attempts. Please wait a few minutes or message us." }, 429);

  const len = Number(request.headers.get("content-length") ?? 0);
  if (len > MAX_BODY) return json({ ok: false, error: "Your payment file is too large. Please upload a smaller screenshot." }, 413);

  let b: Body;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY) return json({ ok: false, error: "Your payment file is too large. Please upload a smaller screenshot." }, 413);
    b = JSON.parse(text);
  } catch {
    return json({ ok: false, error: "We couldn't read your booking. Please try again." }, 400);
  }
  if (b.website) return json({ ok: false, error: "Please try again." }, 400);
  if (typeof b.submissionId !== "string" || !/^[a-zA-Z0-9-]{8,64}$/.test(b.submissionId))
    return json({ ok: false, error: "Please refresh the page and try again." }, 400);

  const cfg = await getConfig();
  const today = manilaToday();
  const details = {
    name: String(b.details?.name ?? "").trim().slice(0, 80),
    mobile: normalizeMobile(String(b.details?.mobile ?? "")),
    email: String(b.details?.email ?? "").trim().slice(0, 120),
    facebook: String(b.details?.facebook ?? "").trim().slice(0, 300),
    guests: Number(b.details?.guests),
    date: String(b.details?.date ?? ""),
  };
  const dErr = validateDetails(details, cfg, today);
  if (hasErrors(dErr)) return json({ ok: false, error: Object.values(dErr)[0], fields: dErr }, 422);

  const rentals = cleanSelection(b.rentals ?? {}, cfg);
  let coupon: AppliedCoupon | null = null;
  if (typeof b.couponCode === "string" && b.couponCode.trim()) {
    const c = await checkCoupon(b.couponCode.slice(0, 40), details.date);
    if (!c.ok) {
      return c.unavailable
        ? json({ ok: false, error: c.error, code: "retry" }, 503)
        : json({ ok: false, error: c.error + " Your booking was not sent. Please review your total.", code: "coupon_invalid" }, 409);
    }
    coupon = c.coupon;
  }
  const q = quote(details.guests, rentals, cfg, coupon);
  if (Number(b.expectedTotal) !== q.total)
    return json({ ok: false, error: "Prices were updated while you were booking. Please review your summary.", code: "price_changed", quote: q }, 409);

  const payment = {
    method: String(b.payment?.method ?? ""),
    amount: Number(b.payment?.amount),
    reference: String(b.payment?.reference ?? "").trim().slice(0, 60),
    paymentDate: String(b.payment?.paymentDate ?? ""),
  };
  const f = b.file;
  const bytes = typeof f?.base64 === "string" ? Math.floor((f.base64.length * 3) / 4) : 0;
  const pErr = validatePayment(payment, f ? { type: String(f.type), size: bytes } : null, q, today);
  if (hasErrors(pErr)) return json({ ok: false, error: Object.values(pErr)[0], fields: pErr }, 422);
  if (!/^[A-Za-z0-9+/=]+$/.test(f.base64.slice(0, 2000)) || bytes > proofUpload.maxSendBytes)
    return json({ ok: false, error: "Please upload your payment file again." }, 422);
  const safeName = String(f.name || "payment").replace(/[^\w.\- ]+/g, "_").slice(0, 80);

  // Early availability check for a friendly message. The final, race-free check happens inside
  // the backend under LockService.
  const av = await getAvailability();
  if (!av.ok) return json({ ok: false, error: "We couldn't confirm availability. Your booking was not sent. Please try again." }, 503);
  if ((av.data.taken[details.date] ?? 0) >= av.data.cottages)
    return json({ ok: false, error: "Sorry, this date was just fully booked. Please choose another date.", code: "date_full" }, 409);

  const r = await submitBooking({
    submissionId: b.submissionId, ...details, quote: q, payment,
    file: { name: safeName, type: String(f.type), base64: f.base64 },
    utm: Object.fromEntries(Object.entries(b.utm ?? {}).filter(([k]) => /^utm_\w+$/.test(k)).map(([k, v]) => [k, String(v).slice(0, 100)])),
  });
  if (r.ok) return json({ ok: true, reference: r.reference, duplicate: !!r.duplicate, quote: q, testMode: isTestMode() });
  if (r.error === "date_full") return json({ ok: false, error: "Sorry, this date was just fully booked. Please choose another date.", code: "date_full" }, 409);
  if (r.error === "price_changed") return json({ ok: false, error: "Prices were updated while you were booking. Please refresh the page and review your summary.", code: "price_changed_backend" }, 409);
  if (r.error.startsWith("coupon_invalid:")) return json({ ok: false, error: r.error.slice(15) + " Your booking was not sent. Please review your total.", code: "coupon_invalid" }, 409);
  if (r.error === "timeout") return json({ ok: false, code: "uncertain", error: "We're still waiting for confirmation. Don't pay again. We'll check if your booking was saved." }, 504);
  return json({ ok: false, error: r.error, code: r.retryable ? "retry" : "rejected" }, r.retryable ? 502 : 422);
};
