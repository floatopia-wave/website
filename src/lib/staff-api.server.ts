// Server-only calls to the website Apps Script for the staff dashboard.
// The backend secret is added by `call` and never reaches the browser.
// BOOKING_MODE=mock serves sample data and two demo logins, with no backend calls at all.
import { call, isMock, mockCoupons } from "@/lib/apps-script.server";
import {
  isBlocking, PENDING,
  type BookingUpdate, type BookingsResponse, type CalendarResponse, type CouponInput, type LogEntry, type ManualBooking, type ManualBookingResult, type StaffBooking, type StaffCoupon, type StaffUser,
} from "@/lib/staff-types";
import type { Session } from "@/lib/staff-session.server";

export type ApiResult<T> = { ok: true; data: T } | { ok: false; status: number; error: string; code?: string; data?: unknown };

type Raw = { success?: boolean; error?: string; code?: string; [k: string]: unknown };

const CODE_STATUS: Record<string, number> = { unauthorized: 401, bad_login: 401, forbidden: 403, must_change: 403, locked: 429, conflict: 409, date_full: 409, not_found: 404, invalid: 400, busy: 503 };

async function staffCall<T>(action: string, extra: Record<string, unknown>, timeoutMs = 25_000): Promise<ApiResult<T & Raw>> {
  const r = await call<Raw>(action, extra, timeoutMs);
  if (!r.ok) return { ok: false, status: 503, error: "The booking system is unreachable. Please try again." };
  const j = r.json;
  if (j.success === true) return { ok: true, data: j as T & Raw };
  const code = typeof j.code === "string" ? j.code : undefined;
  return { ok: false, status: (code && CODE_STATUS[code]) || 400, error: typeof j.error === "string" ? j.error : "Request failed.", code, data: j };
}

const auth = (s: Session) => ({ staffEmail: s.email, staffSession: s.sv });

// ---------------------------------------------------------------- public API

export async function login(email: string, password: string): Promise<ApiResult<{ user: StaffUser; session: string }>> {
  if (isMock()) return mock.login(email, password);
  const r = await staffCall<{ user: StaffUser; session: string }>("staffLogin", { email, password });
  if (r.ok && (typeof r.data.session !== "string" || !r.data.user)) return { ok: false, status: 503, error: "Unexpected reply from the booking system." };
  return r;
}

export async function changePassword(s: Session, currentPassword: string, newPassword: string): Promise<ApiResult<{ user: StaffUser; session: string }>> {
  if (isMock()) return { ok: false, status: 400, error: "Demo accounts can't change passwords." };
  return staffCall("staffChangePassword", { ...auth(s), currentPassword, newPassword });
}

export async function listBookings(s: Session): Promise<ApiResult<BookingsResponse>> {
  if (isMock()) return { ok: true, data: mock.list(s) };
  return staffCall("staffListBookings", auth(s), 40_000);
}

export async function updateBooking(s: Session, u: BookingUpdate): Promise<ApiResult<{ booking: StaffBooking; receipt?: string; receiptError?: string }>> {
  if (isMock()) return mock.update(s, u);
  return staffCall("staffUpdateBooking", { ...auth(s), ...u });
}

export async function addBooking(s: Session, booking: ManualBooking): Promise<ApiResult<ManualBookingResult>> {
  if (isMock()) return mock.add(s, booking);
  return staffCall("staffAddBooking", { ...auth(s), booking }, 40_000);
}

export async function calendar(s: Session): Promise<ApiResult<CalendarResponse>> {
  if (isMock()) return { ok: true, data: mock.calendar() };
  return staffCall("staffCalendar", auth(s), 40_000);
}

export async function blockDate(s: Session, date: string, cottages: number | null, reason: string): Promise<ApiResult<object>> {
  if (isMock()) return mock.block(s, date, cottages, reason);
  return staffCall("staffBlockDate", { ...auth(s), date, cottages, reason });
}

export async function unblockDate(s: Session, date: string): Promise<ApiResult<object>> {
  if (isMock()) return mock.unblock(s, date);
  return staffCall("staffUnblockDate", { ...auth(s), date });
}

export async function activityLog(s: Session): Promise<ApiResult<{ entries: LogEntry[] }>> {
  if (isMock()) return s.role === "Owner" ? { ok: true, data: { entries: mock.log } } : { ok: false, status: 403, error: "Owner access required.", code: "forbidden" };
  return staffCall("staffActivityLog", { ...auth(s), limit: 300 });
}

export async function listCoupons(s: Session): Promise<ApiResult<{ coupons: StaffCoupon[]; today: string }>> {
  if (isMock()) return s.role === "Owner" ? { ok: true, data: mock.coupons() } : { ok: false, status: 403, error: "Owner access required.", code: "forbidden" };
  return staffCall("staffListCoupons", auth(s));
}

export async function saveCoupon(s: Session, coupon: CouponInput): Promise<ApiResult<{ coupon: StaffCoupon }>> {
  if (isMock()) return mock.saveCoupon(s, coupon);
  return staffCall("staffSaveCoupon", { ...auth(s), coupon });
}

export async function receipt(s: Session, reference: string): Promise<ApiResult<{ mimeType: string; name: string; base64: string }>> {
  if (isMock()) {
    // Smallest valid one-page PDF, so the demo download opens.
    const pdf = "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 120]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj 4 0 obj<</Length 52>>stream\nBT /F1 14 Tf 20 60 Td (Sample receipt " + reference.slice(0, 20) + ") Tj ET\nendstream endobj 5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj trailer<</Root 1 0 R>>\n%%EOF";
    return { ok: true, data: { mimeType: "application/pdf", name: `Receipt ${reference}.pdf`, base64: Buffer.from(pdf).toString("base64") } };
  }
  return staffCall("staffGetReceipt", { ...auth(s), reference }, 60_000);
}

export async function proof(s: Session, reference: string): Promise<ApiResult<{ mimeType: string; name: string; base64: string }>> {
  if (isMock()) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="640"><rect width="100%" height="100%" fill="#e6f6f5"/><text x="50%" y="50%" text-anchor="middle" font-family="sans-serif" font-size="22" fill="#08233f">Sample payment proof · ${reference}</text></svg>`;
    return { ok: true, data: { mimeType: "image/svg+xml", name: "sample.svg", base64: Buffer.from(svg).toString("base64") } };
  }
  return staffCall("staffGetProof", { ...auth(s), reference }, 40_000);
}

// ---------------------------------------------------------------- mock (BOOKING_MODE=mock)

const mock = (() => {
  const users: Record<string, StaffUser> = {
    "owner@demo.test": { email: "owner@demo.test", name: "Demo Owner", role: "Owner", mustChange: false },
    "staff@demo.test": { email: "staff@demo.test", name: "Demo Staff", role: "Staff", mustChange: false },
  };
  const PASSWORD = "floatopia-demo";
  const RENTALS = [
    { id: "jetski", name: "Jetski", price: 7000, unit: "hour", maxQty: 4 },
    { id: "snorkel", name: "Snorkel set", price: 150, unit: "day", maxQty: 20 },
  ];
  const manila = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
  const add = (ymd: string, n: number) => new Date(Date.parse(ymd + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
  const names = ["Juan Dela Cruz", "Maria Santos", "Paolo Reyes", "Andrea Lim", "Carlo Mendoza", "Bea Villanueva", "Mark Tan", "Grace Uy", "Leo Navarro", "Ana Ramos"];
  const statuses = [PENDING, PENDING, "Confirmed", "Confirmed", "Upcoming", "Completed", "Cancelled", "Confirmed", PENDING, "Rejected"];
  const today = manila();
  const bookings: StaffBooking[] = names.map((name, i) => {
    const guests = [12, 30, 25, 40, 18, 22, 45, 10, 28, 15][i]!;
    const extra = Math.max(0, guests - 25);
    const items = i % 3 === 0 ? [{ id: "jetski", name: "Jetski", qty: 1, unitPrice: 7000, amount: 7000 }] : i % 3 === 1 ? [{ id: "snorkel", name: "Snorkel set", qty: 4, unitPrice: 150, amount: 600 }] : [];
    const rentalsTotal = items.reduce((s, x) => s + x.amount, 0);
    const discount = i === 4 ? Math.round((4500 + extra * 100 + rentalsTotal) * 0.1) : 0;
    const total = 4500 + extra * 100 + rentalsTotal - discount;
    const sent = i % 4 === 0 ? total : 2000;
    const date = add(today, [2, 3, 0, 0, 9, -6, 5, 14, 3, 7][i]!);
    return {
      origin: "website", reference: `FWW-${date.slice(5, 7)}${date.slice(8, 10)}${date.slice(2, 4)}-DEMO${i}`,
      createdAt: new Date(Date.now() - (10 - i) * 7200e3).toISOString(),
      date, status: statuses[i]!, paymentStatus: statuses[i] === PENDING ? "Pending Verification" : statuses[i] === "Rejected" ? "Rejected" : "Verified",
      name, mobile: `0917${String(1234567 + i * 111).padStart(7, "0")}`, email: i % 2 ? "" : `${name.split(" ")[0]!.toLowerCase()}@example.com`,
      facebook: i % 3 === 0 ? "https://facebook.com/example" : "", guests, cottageRate: 4500,
      rentals: items.map((x) => `${x.name} × ${x.qty}`).join(", "), rentalsTotal, total, depositDue: 2000, amountSent: sent, balance: Math.max(0, total - sent),
      paymentMethod: i % 2 ? "PNB" : "GCash", paymentReference: String(90123450 + i), paymentDate: add(today, -1), hasProof: true, source: "website",
      staffNotes: i === 3 ? "Bringing a birthday cake" : "", reviewedBy: statuses[i] === PENDING ? "" : "Demo Owner",
      reviewedAt: statuses[i] === PENDING ? "" : new Date(Date.now() - 3600e3).toISOString(), extraGuests: extra, extraGuestsTotal: extra * 100, items,
      ...(discount ? { couponCode: "WELCOME10", discount } : {}),
    };
  });
  const calRows: [number, string, string, string, number, number, string, string][] = [
    [0, "Sitti Asan", "09465673471", "34150", 4500, 2000, "GCash", "Confirmed"],
    [2, "Walk-in", "", "", 4500, 4500, "Cash", "Confirmed"],
    [4, "Mary Grace Ceniza", "09094564436", "94043", 4500, 2000, "GCash", "Confirmed"],
    [4, "Family", "", "", 0, 0, "Free", "Confirmed"],
    [9, "Rowel Biale", "09076786172", "7900", 4500, 2000, "GCash", "Pending"],
  ];
  calRows.forEach(([d, name, mobile, ref, rate, paid, method, status], i) => bookings.push({
    origin: "calendar", reference: `CAL-ROW-${40 + i}`, legacyRow: 40 + i, createdAt: "", date: add(today, d), status, paymentStatus: "",
    name, mobile, email: "", facebook: "", guests: null, cottageRate: rate, rentals: "", rentalsTotal: null, total: rate, depositDue: null,
    amountSent: paid, balance: Math.max(0, rate - paid), paymentMethod: method, paymentReference: ref, paymentDate: "", hasProof: false,
    source: "Existing calendar", staffNotes: i === 0 ? "Regular guest. Prefers the cottage near the dock.\nAsked for extra life vests for 2 kids." : "", reviewedBy: "", reviewedAt: "", extraGuests: null, extraGuestsTotal: null, items: [],
  }));
  const blockedRows: CalendarResponse["blockedRows"] = [{ date: add(today, 11), cottages: null, reason: "Maintenance" }];
  const legacy: Record<string, number> = {};
  for (const b of bookings) if (b.origin === "calendar" && isBlocking(b.status)) legacy[b.date] = (legacy[b.date] ?? 0) + 1;
  const log: LogEntry[] = [{ at: new Date().toISOString(), action: "staffLogin", reference: "", result: "signed_in", detail: "owner@demo.test" }];
  const note = (action: string, reference: string, result: string, detail: string) => log.unshift({ at: new Date().toISOString(), action, reference, result, detail });
  const couponUses = (code: string) => bookings.filter((b) => b.couponCode === code && !/cancel|reject/i.test(b.status)).length;
  const taken = () => {
    const t: Record<string, number> = {};
    for (const b of bookings) if (b.origin !== "calendar" && isBlocking(b.status)) t[b.date] = (t[b.date] ?? 0) + 1;
    for (const r of blockedRows) t[r.date] = (t[r.date] ?? 0) + (r.cottages ?? 2);
    for (const [d, n] of Object.entries(legacy)) t[d] = (t[d] ?? 0) + n;
    return t;
  };

  return {
    log,
    login(email: string, password: string): ApiResult<{ user: StaffUser; session: string }> {
      const u = users[email.trim().toLowerCase()];
      if (!u || password !== PASSWORD) return { ok: false, status: 401, error: "Wrong email or password.", code: "bad_login" };
      note("staffLogin", "", "signed_in", u.email);
      return { ok: true, data: { user: u, session: "demo" } };
    },
    list(s: Session): BookingsResponse {
      return {
        user: users[s.email] ?? { email: s.email, name: s.name, role: s.role, mustChange: false },
        bookings: structuredClone(bookings),
        statuses: [PENDING, "Confirmed", "Upcoming", "Checked In", "Completed", "Cancelled", "Rejected"],
        paymentStatuses: ["Pending Verification", "Verified", "Fully Paid", "Rejected", "Refunded", "Unpaid"],
        settings: {
          cottages: 2, startTime: "8:00 AM", endTime: "4:00 PM", timezone: "Asia/Manila", today: manila(),
          rate: 4500, includedGuests: 25, extraGuestFee: 100, maxGuests: 45, deposit: 2000, rentals: RENTALS,
          paymentMethods: ["GCash", "PNB", "Cash", "Bank Transfer", "Other"], sources: ["Phone", "Messenger", "Walk-in", "Other"],
        },
      };
    },
    update(s: Session, u: BookingUpdate): ApiResult<{ booking: StaffBooking }> {
      const b = bookings.find((x) => x.reference === u.reference && x.origin !== "calendar");
      if (!b) return { ok: false, status: 404, error: "Not found.", code: "not_found" };
      if (b.status !== u.expectedStatus) return { ok: false, status: 409, error: `Someone else already changed this booking to ${b.status}. Refresh to see the latest.`, code: "conflict", data: { booking: b } };
      if (u.status && u.status !== b.status) {
        if (isBlocking(u.status) && !isBlocking(b.status) && (taken()[b.date] ?? 0) >= 2) return { ok: false, status: 409, error: `${b.date} is already fully booked, so this booking cannot be re-activated.`, code: "date_full" };
        if (u.paymentStatus === undefined && b.status === PENDING) b.paymentStatus = u.status === "Confirmed" ? "Verified" : u.status === "Rejected" ? "Rejected" : b.paymentStatus;
        b.status = u.status;
      }
      if (u.paymentStatus !== undefined) b.paymentStatus = u.paymentStatus;
      if (u.notes !== undefined) b.staffNotes = u.notes.slice(0, 2000);
      const approved = u.status === "Confirmed" && u.expectedStatus === PENDING;
      if (approved) b.hasReceipt = true;
      b.reviewedBy = s.name || s.email;
      b.reviewedAt = new Date().toISOString();
      note("staffUpdate", b.reference, b.status.toLowerCase(), `by ${b.reviewedBy}`);
      return { ok: true, data: { booking: structuredClone(b), ...(approved ? { receipt: "created" } : {}) } };
    },
    add(s: Session, m: ManualBooking): ApiResult<ManualBookingResult> {
      const dup = bookings.find((b) => (b as StaffBooking & { submissionId?: string }).submissionId === m.submissionId);
      if (dup) return { ok: true, data: { reference: dup.reference, duplicate: true } };
      if (!["Phone", "Messenger", "Walk-in", "Other"].includes(m.source)) return { ok: false, status: 400, error: "Please choose where the booking came from.", code: "invalid" };
      if (m.name.trim().length < 2) return { ok: false, status: 400, error: "Please enter the guest's name.", code: "invalid" };
      if (!(m.guests >= 1 && m.guests <= 45)) return { ok: false, status: 400, error: "Guests must be between 1 and 45.", code: "invalid" };
      const items = m.rentals.filter((r) => r.qty > 0).map((r) => {
        const x = RENTALS.find((y) => y.id === r.id)!;
        return { id: x.id, name: x.name, qty: r.qty, unitPrice: x.price, amount: x.price * r.qty };
      });
      const extra = Math.max(0, m.guests - 25);
      const rentalsTotal = items.reduce((t, x) => t + x.amount, 0);
      const total = 4500 + extra * 100 + rentalsTotal;
      if (!(m.amountPaid >= 0 && m.amountPaid <= total)) return { ok: false, status: 400, error: "Downpayment must be between ₱0 and the total.", code: "invalid" };
      const already = taken()[m.date] ?? 0;
      if (already >= 2 && !m.allowOverbook) return { ok: false, status: 409, error: `${m.date} already has ${already} of 2 cottages taken.`, code: "date_full", data: { taken: already, cottages: 2 } };
      const reference = `FWW-${m.date.slice(5, 7)}${m.date.slice(8, 10)}${m.date.slice(2, 4)}-M${bookings.length}`;
      const b: StaffBooking & { submissionId?: string } = {
        origin: "website", reference, submissionId: m.submissionId, createdAt: new Date().toISOString(), date: m.date, status: "Confirmed",
        paymentStatus: m.amountPaid >= total ? "Fully Paid" : m.amountPaid > 0 ? "Verified" : "Unpaid",
        name: m.name.trim(), mobile: m.mobile.replace(/[\s()-]/g, ""), email: "", facebook: m.facebook, guests: m.guests, cottageRate: 4500,
        rentals: items.map((x) => `${x.name} × ${x.qty}`).join(", "), rentalsTotal, total, depositDue: 2000, amountSent: m.amountPaid, balance: total - m.amountPaid,
        paymentMethod: m.amountPaid > 0 ? m.paymentMethod : "", paymentReference: m.amountPaid > 0 ? m.paymentReference : "", paymentDate: m.amountPaid > 0 ? manila() : "",
        hasProof: false, source: m.source, staffNotes: m.notes.slice(0, 2000), reviewedBy: s.name || s.email, reviewedAt: new Date().toISOString(),
        extraGuests: extra, extraGuestsTotal: extra * 100, items,
      };
      bookings.push(b);
      note("staffAddBooking", reference, already >= 2 ? "saved_overbooked" : "saved", `${m.date} · ${m.source} · ${b.name} · by ${b.reviewedBy}`);
      return { ok: true, data: { reference, booking: structuredClone(b), overbooked: already >= 2, takenAfter: already + 1, cottages: 2 } };
    },
    calendar(): CalendarResponse {
      const website: Record<string, number> = {};
      for (const b of bookings) if (b.origin !== "calendar" && isBlocking(b.status)) website[b.date] = (website[b.date] ?? 0) + 1;
      const blocked: Record<string, number> = {};
      for (const r of blockedRows) blocked[r.date] = (blocked[r.date] ?? 0) + (r.cottages ?? 2);
      return { cottages: 2, today: manila(), website, blocked, legacy: { ...legacy }, legacyError: "", blockedRows: structuredClone(blockedRows) };
    },
    block(s: Session, date: string, cottages: number | null, reason: string): ApiResult<object> {
      if (s.role !== "Owner") return { ok: false, status: 403, error: "Owner access required.", code: "forbidden" };
      if (blockedRows.some((r) => r.date === date)) return { ok: false, status: 400, error: `${date} already has a block. Remove it first to change it.`, code: "invalid" };
      blockedRows.push({ date, cottages, reason });
      note("staffBlockDate", "", "blocked", `${date} · by ${s.name}`);
      return { ok: true, data: {} };
    },
    coupons(): { coupons: StaffCoupon[]; today: string } {
      return { today: manila(), coupons: mockCoupons.map((c) => ({ ...structuredClone(c), uses: couponUses(c.code) })) };
    },
    saveCoupon(s: Session, c: CouponInput): ApiResult<{ coupon: StaffCoupon }> {
      if (s.role !== "Owner") return { ok: false, status: 403, error: "Owner access required.", code: "forbidden" };
      const i = mockCoupons.findIndex((x) => x.code === c.code);
      if (c.isNew && i >= 0) return { ok: false, status: 400, error: `${c.code} already exists. Edit it instead.`, code: "invalid" };
      if (!c.isNew && i < 0) return { ok: false, status: 404, error: `${c.code} was not found.`, code: "not_found" };
      const saved = { code: c.code, type: c.type, value: c.value, ranges: [...c.ranges].sort((a, b) => a.from.localeCompare(b.from)), active: c.active, note: c.note, updatedAt: new Date().toISOString(), updatedBy: s.name || s.email };
      if (i >= 0) mockCoupons[i] = saved; else mockCoupons.push(saved);
      note("staffSaveCoupon", "", c.isNew ? "created" : "updated", `${c.code} · by ${saved.updatedBy}`);
      return { ok: true, data: { coupon: { ...saved, uses: couponUses(c.code) } } };
    },
    unblock(s: Session, date: string): ApiResult<object> {
      if (s.role !== "Owner") return { ok: false, status: 403, error: "Owner access required.", code: "forbidden" };
      const i = blockedRows.findIndex((r) => r.date === date);
      if (i < 0) return { ok: false, status: 404, error: `${date} is not blocked.`, code: "not_found" };
      blockedRows.splice(i, 1);
      note("staffUnblockDate", "", "unblocked", `${date} · by ${s.name}`);
      return { ok: true, data: {} };
    },
  };
})();
