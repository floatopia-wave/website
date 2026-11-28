// Server-only client for the existing Floatopia Apps Script web app.
// The URL and secret come from environment variables and never reach the browser.
import { APPS_SCRIPT_URL, APPS_SCRIPT_SECRET, BOOKING_MODE } from "astro:env/server";
import { fallbackConfig, type BookingConfig, type Quote } from "@/lib/booking-rules";

export type Availability = { cottages: number; taken: Record<string, number> };
export type SubmitResult =
  | { ok: true; reference: string; duplicate?: boolean }
  | { ok: false; error: string; retryable: boolean };

export const isMock = () => BOOKING_MODE !== "live";
const configured = () => Boolean(APPS_SCRIPT_URL && APPS_SCRIPT_SECRET);

const TIMEOUT_MS = 25_000;

async function call<T>(action: string, extra: Record<string, unknown> = {}, timeoutMs = TIMEOUT_MS): Promise<{ ok: true; json: T } | { ok: false; status: number; error: string; timedOut?: boolean }> {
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

/**
 * Booking rules. Uses the backend's `getConfig` when the script supports it (proposed change #1),
 * otherwise the site's own config with the backend's cottage count.
 */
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
      includedGuests: num(c.includedGuests, base.includedGuests),
      extraGuestFee: num(c.extraGuestFee, base.extraGuestFee),
      maxGuests: num(c.maxGuests, base.maxGuests),
      deposit: num(c.deposit, base.deposit),
      depositPolicy: typeof c.depositPolicy === "string" ? c.depositPolicy : base.depositPolicy,
      rentals: Array.isArray(c.rentals) && c.rentals.length ? base.rentals.map((r) => {
        const b = c.rentals!.find((x) => x.id === r.id || x.id === r.legacyId);
        return b ? { ...r, price: num(b.price, r.price) } : r;
      }) : base.rentals,
      paymentAccounts: Array.isArray(c.paymentAccounts) && c.paymentAccounts.length ? c.paymentAccounts : base.paymentAccounts,
    };
  }
  const a = await getAvailability();
  return fallbackConfig(a.ok ? a.data.cottages : 2);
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

/** Sends a booking using the existing `submitCustomerBooking` contract, plus new optional fields. */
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
  const r = await call<{ success?: boolean; reference?: string; error?: string; duplicate?: boolean }>("submitCustomerBooking", {
    booking: {
      submissionId: b.submissionId,
      date: b.date,
      name: b.name,
      mobile: b.mobile,
      facebook: b.facebook,
      guests: b.guests,
      rentals: q.rentalLines.map((l) => ({ label: l.label, qty: l.qty, unit: l.unit, amount: l.amount })),
      cottageRate: q.cottageRate,
      rentalsTotal: q.rentalsTotal,
      total: q.total,
      originalAmount: q.total,
      discountAmount: 0,
      couponCode: "",
      couponName: "",
      couponDescription: "",
      discountType: "",
      discountValue: 0,
      deposit: q.deposit,
      balance: Math.max(0, q.total - b.payment.amount),
      paymentMethod: b.payment.method,
      amountTransferred: b.payment.amount,
      paymentReference: b.payment.reference,
      paymentDate: b.payment.paymentDate,
      status: "Pending Payment Verification",
      paymentStatus: "Pending Verification",
      file: { name: b.file.name, mimeType: b.file.type, base64: b.file.base64 },
      // New fields. Ignored by the current script until it is updated (proposed change #5).
      email: b.email,
      includedGuests: q.includedGuests,
      extraGuests: q.extraGuests,
      extraGuestFee: q.extraGuestFee,
      extraGuestsTotal: q.extraGuestsTotal,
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
  return { ok: false, error: r.json.error || "The booking was not accepted.", retryable: false };
}

/** Status lookup by submission ID. Needs proposed change #4; returns "unsupported" until then. */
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
