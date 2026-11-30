// Browser-side helpers for the booking flow: API calls, draft persistence, file preparation.
import type { AppliedCoupon, BookingConfig, Quote, RentalSelection, FieldErrors } from "@/lib/booking-rules";
import { proofUpload } from "@/config/payment";

export type AvailabilityResponse = { ok: true; cottages: number; taken: Record<string, number>; fetchedAt: string } | { ok: false; error: string };
export type ConfigResponse = { ok: true; config: BookingConfig; testMode: boolean };
export type SubmitResponse =
  | { ok: true; reference: string; duplicate: boolean; quote: Quote; testMode: boolean }
  | { ok: false; error: string; code?: "price_changed" | "price_changed_backend" | "coupon_invalid" | "date_full" | "uncertain" | "retry" | "rejected"; fields?: FieldErrors; quote?: Quote };

async function getJson<T>(url: string, init?: RequestInit, timeoutMs = 20_000): Promise<T> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: ctrl.signal, headers: { Accept: "application/json", ...(init?.headers ?? {}) } });
    return (await res.json()) as T;
  } finally {
    clearTimeout(t);
  }
}

export const fetchAvailability = () => getJson<AvailabilityResponse>("/api/availability");
export const fetchConfig = () => getJson<ConfigResponse>("/api/config");
export const fetchStatus = (id: string) =>
  getJson<{ ok: boolean; state: "saved" | "not_found" | "unsupported" | "error"; reference?: string }>(`/api/bookings/status?id=${encodeURIComponent(id)}`, undefined, 15_000);

/** A coupon the server accepted, remembered with the date it was checked for. */
export type DatedCoupon = AppliedCoupon & { date: string };

export async function checkCouponCode(code: string, date: string): Promise<{ ok: true; coupon: AppliedCoupon } | { ok: false; error: string }> {
  try {
    return await getJson("/api/coupon", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code, date }) }, 20_000);
  } catch {
    return { ok: false, error: "We couldn't check that code. Check your connection and try again." };
  }
}

export async function submit(body: unknown): Promise<SubmitResponse> {
  try {
    return await getJson<SubmitResponse>("/api/bookings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }, 90_000);
  } catch {
    // Network drop or our own timeout: the booking may or may not have been saved.
    return { ok: false, code: "uncertain", error: "We lost the connection while sending your booking. Don't pay again. We'll check whether it was saved." };
  }
}

// ---------- Draft persistence ----------
export type Draft = {
  v: 1;
  submissionId: string;
  step: number;
  date: string;
  details: { name: string; mobile: string; email: string; facebook: string; guests: number };
  rentals: RentalSelection;
  payment: { method: string; amount: string; reference: string; paymentDate: string };
  coupon?: DatedCoupon | null;
  /** Set once a submit was attempted, so a reload checks status before allowing another submit. */
  submittedAt?: number;
};
export type Confirmation = { reference: string; name: string; date: string; total: number; deposit: number; amountPaid: number; guests: number; testMode: boolean; couponCode?: string; discount?: number };

const DRAFT = "fw_booking_draft_v1";
const CONFIRM = "fw_booking_confirmation_v1";

export const newSubmissionId = () =>
  (crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`);

export function loadDraft(): Draft | null {
  try {
    const d = JSON.parse(localStorage.getItem(DRAFT) || "null") as Draft | null;
    if (!d || d.v !== 1) return null;
    // Drafts older than 3 days start fresh (prices or availability may have changed).
    if (d.submittedAt === undefined && Date.now() - Number(localStorage.getItem(DRAFT + "_at") || 0) > 3 * 864e5) return null;
    return d;
  } catch { return null; }
}
export function saveDraft(d: Draft) {
  try { localStorage.setItem(DRAFT, JSON.stringify(d)); localStorage.setItem(DRAFT + "_at", String(Date.now())); } catch {}
}
export function clearDraft() {
  try { localStorage.removeItem(DRAFT); localStorage.removeItem(DRAFT + "_at"); } catch {}
}
export function saveConfirmation(c: Confirmation) { try { sessionStorage.setItem(CONFIRM, JSON.stringify(c)); } catch {} }
export function loadConfirmation(): Confirmation | null { try { return JSON.parse(sessionStorage.getItem(CONFIRM) || "null"); } catch { return null; } }
export function clearConfirmation() { try { sessionStorage.removeItem(CONFIRM); } catch {} }

// ---------- Payment proof ----------
export type PreparedFile = { name: string; type: string; size: number; base64: string; previewUrl?: string };

const readAsDataUrl = (blob: Blob) => new Promise<string>((res, rej) => {
  const r = new FileReader();
  r.onload = () => res(String(r.result));
  r.onerror = () => rej(r.error);
  r.readAsDataURL(blob);
});

/** Validates the file and shrinks large photos so uploads work on slow mobile data. */
export async function prepareProof(file: File): Promise<{ ok: true; file: PreparedFile } | { ok: false; error: string }> {
  const type = file.type || (file.name.toLowerCase().endsWith(".pdf") ? "application/pdf" : "");
  if (!(proofUpload.types as readonly string[]).includes(type)) return { ok: false, error: "Please upload a JPG, PNG, WebP or PDF file." };
  if (file.size > proofUpload.maxInputBytes) return { ok: false, error: "That file is over 15 MB. Please take a screenshot instead." };

  let blob: Blob = file;
  let outType = type;
  let name = file.name;
  if (type.startsWith("image/")) {
    try {
      const bmp = await createImageBitmap(file);
      const scale = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
      if (scale < 1 || file.size > 1_200_000) {
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(bmp.width * scale);
        canvas.height = Math.round(bmp.height * scale);
        canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
        blob = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("encode"))), "image/jpeg", 0.82));
        outType = "image/jpeg";
        name = name.replace(/\.\w+$/, "") + ".jpg";
      }
      bmp.close();
    } catch {
      // Fall back to the original file if the browser can't decode it.
    }
  }
  if (blob.size > proofUpload.maxSendBytes) return { ok: false, error: "That file is still over 3 MB after compressing. Please upload a screenshot instead." };
  const dataUrl = await readAsDataUrl(blob);
  const base64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
  return { ok: true, file: { name, type: outType, size: blob.size, base64, previewUrl: outType.startsWith("image/") ? dataUrl : undefined } };
}

export const peso = (n: number) => `₱${Math.round(n).toLocaleString("en-PH")}`;

export function formatDate(ymd: string, opts: Intl.DateTimeFormatOptions = { weekday: "long", month: "long", day: "numeric", year: "numeric" }) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return "";
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y!, m! - 1, d!)).toLocaleDateString("en-PH", { ...opts, timeZone: "UTC" });
}
export const nextDay = (ymd: string) => {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y!, m! - 1, d! + 1)).toISOString().slice(0, 10);
};
