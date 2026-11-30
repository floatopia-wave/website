// Pure booking rules shared by the browser (instant feedback) and the server (the real check).
import { cottage, deposit, rentals as rentalCatalog, type Rental } from "@/config/pricing";
import { paymentAccounts, paymentMethods, proofUpload, type PaymentAccount } from "@/config/payment";

export type BookingConfig = {
  source: "backend" | "fallback";
  cottages: number;
  rate: number;
  includedGuests: number;
  extraGuestFee: number;
  maxGuests: number;
  deposit: number;
  depositPolicy: string;
  startTime: string;
  endTime: string;
  rentals: Pick<Rental, "id" | "legacyId" | "name" | "price" | "unit" | "priceLabel" | "qtyLabel" | "maxQty" | "note" | "confirmationNote">[];
  paymentAccounts: PaymentAccount[];
};

export const fallbackConfig = (cottages = 2): BookingConfig => ({
  source: "fallback",
  cottages,
  rate: cottage.rate,
  includedGuests: cottage.includedGuests,
  extraGuestFee: cottage.extraGuestFee,
  maxGuests: cottage.maxGuests,
  deposit: deposit.amount,
  depositPolicy: deposit.policy,
  startTime: cottage.startTime,
  endTime: cottage.endTime,
  rentals: rentalCatalog.map(({ id, legacyId, name, price, unit, priceLabel, qtyLabel, maxQty, note, confirmationNote }) =>
    ({ id, legacyId, name, price, unit, priceLabel, qtyLabel, maxQty, note, confirmationNote })),
  paymentAccounts,
});

export type RentalSelection = Record<string, number>;

// ---------- Coupons ----------
export type CouponType = "percent" | "fixed";
/** A code the backend accepted for a booking date. */
export type AppliedCoupon = { code: string; type: CouponType; value: number };
export type DateRange = { from: string; to: string };

export const normalizeCouponCode = (s: string) => s.trim().toUpperCase().replace(/\s+/g, "");
export const isCouponCode = (s: string) => /^[A-Z0-9-]{3,20}$/.test(s);

/** Whole pesos, never more than the subtotal. Same formula as couponDiscount_ in the Apps Script. */
export function couponDiscount(subtotal: number, c: Pick<AppliedCoupon, "type" | "value"> | null | undefined): number {
  if (!c || !(c.value > 0)) return 0;
  const d = c.type === "fixed" ? Math.round(c.value) : Math.round((subtotal * c.value) / 100);
  return Math.max(0, Math.min(subtotal, d));
}

export const couponLabel = (c: Pick<AppliedCoupon, "type" | "value">) =>
  c.type === "percent" ? `${c.value}% off` : `₱${Math.round(c.value).toLocaleString("en-PH")} off`;

export const inRanges = (ymd: string, ranges: DateRange[]) => ranges.some((r) => ymd >= r.from && ymd <= r.to);

export type QuoteLine = { id: string; label: string; qty: number; unitPrice: number; unit: string; amount: number };
export type Quote = {
  cottageRate: number;
  guests: number;
  includedGuests: number;
  extraGuests: number;
  extraGuestFee: number;
  extraGuestsTotal: number;
  rentalLines: QuoteLine[];
  rentalsTotal: number;
  /** Cottage + extra guests + rentals, before any coupon. */
  subtotal: number;
  couponCode: string;
  discount: number;
  total: number;
  deposit: number;
  balance: number;
};

const whole = (n: unknown) => (typeof n === "number" && Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0);

/** Clamps every rental quantity to 0..maxQty and drops unknown ids. */
export function cleanSelection(sel: RentalSelection, cfg: BookingConfig): RentalSelection {
  const out: RentalSelection = {};
  for (const r of cfg.rentals) {
    const q = Math.min(whole(sel?.[r.id]), r.maxQty);
    if (q > 0) out[r.id] = q;
  }
  return out;
}

export function quote(guests: number, sel: RentalSelection, cfg: BookingConfig, coupon?: AppliedCoupon | null): Quote {
  const g = whole(guests);
  const clean = cleanSelection(sel, cfg);
  const extraGuests = Math.max(0, g - cfg.includedGuests);
  const extraGuestsTotal = extraGuests * cfg.extraGuestFee;
  const rentalLines: QuoteLine[] = cfg.rentals
    .filter((r) => (clean[r.id] ?? 0) > 0)
    .map((r) => {
      const qty = clean[r.id] ?? 0;
      return { id: r.id, label: r.name, qty, unitPrice: r.price, unit: r.unit, amount: qty * r.price };
    });
  const rentalsTotal = rentalLines.reduce((s, l) => s + l.amount, 0);
  const subtotal = cfg.rate + extraGuestsTotal + rentalsTotal;
  const discount = couponDiscount(subtotal, coupon);
  const total = subtotal - discount;
  const dep = Math.min(cfg.deposit, total);
  return {
    cottageRate: cfg.rate, guests: g, includedGuests: cfg.includedGuests, extraGuests, extraGuestFee: cfg.extraGuestFee, extraGuestsTotal, rentalLines, rentalsTotal,
    subtotal, couponCode: discount > 0 && coupon ? coupon.code : "", discount, total, deposit: dep, balance: total - dep,
  };
}

// ---------- Availability ----------
export type DayStatus = "available" | "partial" | "full" | "past";

export function dayStatus(ymd: string, taken: Record<string, number>, cottages: number, today: string): DayStatus {
  if (ymd < today) return "past";
  const t = taken[ymd] ?? 0;
  if (t >= cottages) return "full";
  if (t > 0) return "partial";
  return "available";
}

/** Today's date in the Philippines (UTC+8, no daylight saving), as YYYY-MM-DD. */
export const manilaToday = (now = Date.now()) => new Date(now + 8 * 3600e3).toISOString().slice(0, 10);

// ---------- Validation ----------
export type Details = { name: string; mobile: string; email: string; facebook: string; guests: number; date: string };
export type Payment = { method: string; amount: number; reference: string; paymentDate: string };
export type ProofFile = { name: string; type: string; size: number; base64: string };

export type FieldErrors = Partial<Record<keyof Details | keyof Payment | "file" | "form", string>>;

export const normalizeMobile = (s: string) => s.replace(/[\s()-]/g, "").replace(/^\+63/, "0").replace(/^63(?=9\d{9}$)/, "0");

export function validateDetails(d: Details, cfg: BookingConfig, today: string): FieldErrors {
  const e: FieldErrors = {};
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date) || d.date < today) e.date = "Please pick an available date from today onward.";
  const name = d.name.trim();
  if (name.length < 2) e.name = "Please enter your full name.";
  else if (name.length > 80) e.name = "Please keep your name under 80 characters.";
  if (!/^09\d{9}$/.test(normalizeMobile(d.mobile))) e.mobile = "Enter a PH mobile number like 0917 123 4567.";
  if (d.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(d.email.trim())) e.email = "That email doesn't look right.";
  if (d.facebook.trim() && !/^(https?:\/\/)?(www\.|m\.|web\.)?(facebook\.com|fb\.com)\/.+/i.test(d.facebook.trim()))
    e.facebook = "Paste your Facebook profile link, or leave it empty.";
  if (!Number.isInteger(d.guests) || d.guests < 1 || d.guests > cfg.maxGuests)
    e.guests = `Enter a number of guests from 1 to ${cfg.maxGuests}.`;
  return e;
}

export function validatePayment(p: Payment, file: Pick<ProofFile, "type" | "size"> | null, q: Quote, today: string): FieldErrors {
  const e: FieldErrors = {};
  if (!(paymentMethods as readonly string[]).includes(p.method)) e.method = "Choose how you paid.";
  if (!Number.isFinite(p.amount) || p.amount < q.deposit) e.amount = `The deposit is at least ₱${q.deposit.toLocaleString("en-PH")}.`;
  else if (p.amount > q.total) e.amount = "That's more than the booking total. Please check the amount.";
  const ref = p.reference.trim();
  if (ref.length < 4 || ref.length > 60) e.reference = "Enter the reference number from your receipt.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.paymentDate) || p.paymentDate > today) e.paymentDate = "Enter the date you sent the payment.";
  if (!file) e.file = "Upload a screenshot or PDF of your payment.";
  else if (!(proofUpload.types as readonly string[]).includes(file.type)) e.file = "Upload a JPG, PNG, WebP or PDF file.";
  else if (file.size > proofUpload.maxSendBytes) e.file = "That file is too large. Please upload a file under 3 MB.";
  return e;
}

export const hasErrors = (e: FieldErrors) => Object.keys(e).length > 0;
