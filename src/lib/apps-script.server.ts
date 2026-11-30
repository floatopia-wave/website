// Server-only client for the NEW website booking backend (backend/website-booking-backend.gs),
// a separate Apps Script on the "Floatopia Waves Website Bookings" sheet. The existing
// Floatopia Apps Script is not called. URL and secret come from env vars, never the browser.
import { APPS_SCRIPT_URL, APPS_SCRIPT_SECRET, BOOKING_MODE } from "astro:env/server";
import { fallbackConfig, inRanges, isCouponCode, normalizeCouponCode, type AppliedCoupon, type BookingConfig, type DateRange, type Quote } from "@/lib/booking-rules";

export type Availability = { cottages: number; taken: Record<string, number> };
export type SubmitResult =
  | { ok: true; reference: string; duplicate?: boolean }
  | { ok: false; error: string; retryable: boolean };

export const isMock = () => BOOKING_MODE === "mock";
export const isDryRun = () => BOOKING_MODE === "dryrun";
/** True whenever a submission cannot create a real booking. */
export const isTestMode = () => BOOKING_MODE !== "live";
const configured = () => Boolean(APPS_SCRIPT_URL && APPS_SCRIPT_SECRET);

const TIMEOUT_MS = 25_000;

export async function call<T>(action: string, extra: Record<string, unknown> = {}, timeoutMs = TIMEOUT_MS): Promise<{ ok: true; json: T } | { ok: false; status: number; error: string; timedOut?: boolean }> {
  if (!configured()) return { ok: false, status: 503, error: "Booking backend is not configured." };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(APPS_SCRIPT_URL!, {
      method: "POST",
      // text/plain avoids a CORS preflight that Apps Script cannot answer.
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action, secret: APPS_SCRIPT_SECRET, ...extra }),
      redirect: "follow",
      signal: ctrl.signal,
    });
    const text = await res.text();
    try {
      return { ok: true, json: JSON.parse(text) as T };
    } catch {
      console.error(`[apps-script] ${action}: non-JSON reply (HTTP ${res.status})`);
      return { ok: false, status: res.status, error: "Unexpected reply from booking backend." };
    }
  } catch (e) {
    const timedOut = (e as Error)?.name === "AbortError";
    console.error(`[apps-script] ${action}: ${timedOut ? "timed out" : "network error"}`);
    return { ok: false, status: 504, error: "Booking backend unreachable.", timedOut };
  } finally {
    clearTimeout(timer);
  }
}

// ---------- Mock data (BOOKING_MODE=mock) ----------
function mockAvailability(): Availability {
  const taken: Record<string, number> = {};
  const start = Date.now() + 8 * 3600e3;
  for (let i = 0; i < 120; i++) {
    const d = new Date(start + i * 864e5).toISOString().slice(0, 10);
    const dow = new Date(d + "T00:00:00Z").getUTCDay();
    if (dow === 6) taken[d] = 2; // Saturdays full
    else if (dow === 5 || dow === 0) taken[d] = 1; // Fri/Sun one slot left
    else if (i % 11 === 3) taken[d] = 2;
  }
  return { cottages: 2, taken };
}
const mockSubmissions = new Map<string, string>();

/** Demo coupons (BOOKING_MODE=mock), shared with the staff page's mock so coupons made there work in the demo booking form. */
export type MockCoupon = AppliedCoupon & { ranges: DateRange[]; active: boolean; note: string; updatedAt: string; updatedBy: string };
export const mockCoupons: MockCoupon[] = (() => {
  const d = (n: number) => new Date(Date.now() + 8 * 3600e3 + n * 864e5).toISOString().slice(0, 10);
  return [
    { code: "WELCOME10", type: "percent", value: 10, ranges: [{ from: d(0), to: d(30) }, { from: d(45), to: d(60) }], active: true, note: "Demo: 10% off", updatedAt: new Date().toISOString(), updatedBy: "Demo Owner" },
    { code: "LESS500", type: "fixed", value: 500, ranges: [{ from: d(2), to: d(4) }], active: true, note: "Demo: ₱500 off", updatedAt: new Date().toISOString(), updatedBy: "Demo Owner" },
  ];
})();

// ---------- Public API ----------
export async function getAvailability(): Promise<{ ok: true; data: Availability } | { ok: false; error: string }> {
  if (isMock()) return { ok: true, data: mockAvailability() };
  const r = await call<{ success?: boolean; cottages?: number; taken?: Record<string, number>; error?: string }>("getAvailability");
  if (!r.ok) return { ok: false, error: r.error };
  const j = r.json;
  if (j.success !== true || !j.taken || typeof j.taken !== "object" || !Number.isInteger(j.cottages) || (j.cottages ?? 0) < 1) {
    console.error("[apps-script] getAvailability: rejected or malformed", j.error);
    return { ok: false, error: "Availability is unavailable right now." };
  }
  const taken: Record<string, number> = {};
  for (const [k, v] of Object.entries(j.taken)) if (/^\d{4}-\d{2}-\d{2}$/.test(k) && Number.isFinite(v)) taken[k] = Number(v);
  return { ok: true, data: { cottages: j.cottages!, taken } };
}

/** Booking rules from the backend's Config tab, falling back to the site's own config. */
export async function getConfig(): Promise<BookingConfig> {
  if (isMock()) return fallbackConfig(2);
  const r = await call<{ success?: boolean; config?: Partial<BookingConfig> }>("getConfig", {}, 10_000);
  if (r.ok && r.json.success === true && r.json.config) {
    const base = fallbackConfig(r.json.config.cottages ?? 2);
    const c = r.json.config;
    const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : d);
    return {
      ...base,
      source: "backend",
      cottages: num(c.cottages, base.cottages),
      rate: num(c.rate, base.rate),
      // A backend without these settings charges a flat rate; mirror it so totals always agree.
      includedGuests: c.includedGuests === undefined ? num(c.maxGuests, base.maxGuests) : num(c.includedGuests, base.includedGuests),
      extraGuestFee: c.extraGuestFee === undefined ? 0 : num(c.extraGuestFee, base.extraGuestFee),
      maxGuests: num(c.maxGuests, base.maxGuests),
      deposit: num(c.deposit, base.deposit),
      depositPolicy: typeof c.depositPolicy === "string" && c.depositPolicy ? c.depositPolicy : base.depositPolicy,
      startTime: typeof c.startTime === "string" && c.startTime ? c.startTime : base.startTime,
      endTime: typeof c.endTime === "string" && c.endTime ? c.endTime : base.endTime,
      rentals: Array.isArray(c.rentals) ? base.rentals.flatMap((r) => {
        // Only rentals the backend lists are offered; the backend's price and max quantity win.
        const b = c.rentals!.find((x) => x.id === r.id || x.id === r.legacyId);
        return b ? [{ ...r, price: num(b.price, r.price), maxQty: Math.floor(num(b.maxQty, r.maxQty)) }] : [];
      }) : base.rentals,
      paymentAccounts: Array.isArray(c.paymentAccounts) && c.paymentAccounts.length ? c.paymentAccounts : base.paymentAccounts,
    };
  }
  const a = await getAvailability();
  return fallbackConfig(a.ok ? a.data.cottages : 2);
}

export type CouponCheck = { ok: true; coupon: AppliedCoupon } | { ok: false; error: string; unavailable?: boolean };

/** Is this code good for this booking date? The backend's Coupons tab decides. */
export async function checkCoupon(rawCode: string, date: string): Promise<CouponCheck> {
  const code = normalizeCouponCode(rawCode);
  if (!isCouponCode(code)) return { ok: false, error: "That coupon code isn't valid." };
  if (isMock()) {
    const c = mockCoupons.find((x) => x.code === code && x.active);
    if (!c) return { ok: false, error: "That coupon code isn't valid." };
    if (!inRanges(date, c.ranges)) return { ok: false, error: `${code} doesn't work for that date.` };
    return { ok: true, coupon: { code: c.code, type: c.type, value: c.value } };
  }
  const r = await call<{ success?: boolean; valid?: boolean; error?: string; coupon?: Partial<AppliedCoupon> }>("checkCoupon", { code, date }, 15_000);
  if (!r.ok || r.json.success !== true) return { ok: false, unavailable: true, error: "We couldn't check that code right now. Please try again." };
  const c = r.json.coupon;
  if (r.json.valid !== true || !c || typeof c.code !== "string" || (c.type !== "percent" && c.type !== "fixed") || !(typeof c.value === "number" && c.value > 0)) {
    return { ok: false, error: r.json.error || "That coupon code isn't valid." };
  }
  return { ok: true, coupon: { code: c.code, type: c.type, value: c.value } };
}

export type SubmitInput = {
  submissionId: string;
  date: string;
  name: string;
  mobile: string;
  email: string;
  facebook: string;
  guests: number;
  quote: Quote;
  payment: { method: string; amount: number; reference: string; paymentDate: string };
  file: { name: string; type: string; base64: string };
  utm?: Record<string, string>;
};

/**
 * Sends a booking to the new backend. The backend recomputes every price from its own Config tab,
 * re-checks availability (its own sheet plus a read-only look at the existing calendar) inside a
 * lock, and rejects the booking if anything differs. It is idempotent on submissionId.
 */
export async function submitBooking(b: SubmitInput): Promise<SubmitResult> {
  if (isMock()) {
    await new Promise((r) => setTimeout(r, 900));
    const existing = mockSubmissions.get(b.submissionId);
    if (existing) return { ok: true, reference: existing, duplicate: true };
    const ref = `TEST-${b.date.slice(5).replace("-", "")}-${b.submissionId.slice(0, 6).toUpperCase()}`;
    mockSubmissions.set(b.submissionId, ref);
    return { ok: true, reference: ref };
  }
  const q = b.quote;
  const r = await call<{ success?: boolean; reference?: string; error?: string; code?: string; duplicate?: boolean; dryRun?: boolean }>("submitBooking", {
    dryRun: isDryRun(),
    booking: {
      submissionId: b.submissionId,
      date: b.date,
      name: b.name,
      mobile: b.mobile,
      email: b.email,
      facebook: b.facebook,
      guests: b.guests,
      rentals: q.rentalLines.map((l) => ({ id: l.id, qty: l.qty })),
      couponCode: q.couponCode,
      expectedTotal: q.total,
      payment: b.payment,
      file: { name: b.file.name, mimeType: b.file.type, base64: b.file.base64 },
      source: "website",
      utm: b.utm ?? {},
    },
  }, 60_000);
  if (!r.ok) {
    // A timeout may mean the script saved the booking. The client keeps the same submission ID
    // and checks status before letting the customer resubmit.
    return { ok: false, error: r.timedOut ? "timeout" : r.error, retryable: true };
  }
  if (r.json.success === true && r.json.reference) return { ok: true, reference: r.json.reference, duplicate: r.json.duplicate };
  if (r.json.code === "date_full") return { ok: false, error: "date_full", retryable: false };
  if (r.json.code === "price_changed") return { ok: false, error: "price_changed", retryable: false };
  if (r.json.code === "coupon_invalid") return { ok: false, error: "coupon_invalid:" + (r.json.error || "That coupon code no longer works."), retryable: false };
  if (r.json.code === "busy") return { ok: false, error: "The booking system is busy. Please try again in a moment.", retryable: true };
  return { ok: false, error: r.json.error || "The booking was not accepted.", retryable: false };
}

/** Status lookup by submission ID, used to recover after a timeout. */
export async function getSubmissionStatus(submissionId: string): Promise<{ state: "saved"; reference: string } | { state: "not_found" | "unsupported" | "error" }> {
  if (isMock()) {
    const ref = mockSubmissions.get(submissionId);
    return ref ? { state: "saved", reference: ref } : { state: "not_found" };
  }
  const r = await call<{ success?: boolean; found?: boolean; reference?: string; error?: string }>("getSubmissionStatus", { submissionId }, 10_000);
  if (!r.ok) return { state: "error" };
  if (r.json.success === true && r.json.found && r.json.reference) return { state: "saved", reference: r.json.reference };
  if (r.json.success === true && r.json.found === false) return { state: "not_found" };
  return { state: "unsupported" };
}
